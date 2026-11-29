import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';
import '../services/api_client.dart';
import 'auth_kit.dart';

const String _deviceIdKey = 'device_id';

/// Builds the production [ApiClient], persisting a random device identifier.
ApiClient createDefaultApiClient() {
  return ApiClient(deviceIdProvider: _loadDeviceId);
}

Future<String> _loadDeviceId() async {
  final prefs = await SharedPreferences.getInstance();
  final existing = prefs.getString(_deviceIdKey);
  if (existing != null && existing.isNotEmpty) return existing;
  final random = Random.secure();
  final id = List.generate(
    16,
    (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
  ).join();
  await prefs.setString(_deviceIdKey, id);
  return id;
}

/// Picks the Arabic or English text from the active locale.
String localizedText(BuildContext context, String ar, String en) {
  return Localizations.localeOf(context).languageCode == 'ar' ? ar : en;
}

/// The VerificationCode screen, built by hand (a design sync never rewrites it): four digit boxes on the dark
/// Onboarding look (auth_kit.dart), the cursor moves on by itself, Arabic and English.
///
/// The e-mail comes from [email] or, when empty, from the route argument sent by ForgotPasswordScreen.
class VerificationCodeScreen extends StatefulWidget {
  const VerificationCodeScreen({super.key, this.email = '', this.apiClient});

  final String email;
  final ApiClient? apiClient;

  @override
  State<VerificationCodeScreen> createState() => _VerificationCodeScreenState();
}

class _VerificationCodeScreenState extends State<VerificationCodeScreen> {
  late final ApiClient _client = widget.apiClient ?? createDefaultApiClient();
  final List<TextEditingController> _digits =
      List.generate(4, (_) => TextEditingController());
  final List<FocusNode> _nodes = List.generate(4, (_) => FocusNode());
  bool _resending = false;
  bool _verifying = false;
  bool _announced = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_announced || _email.isEmpty) return;
    _announced = true;
    final email = _email;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      AppFeedback.info(
        context,
        say(
          context,
          en: 'Enter the code sent to $email',
          ar: 'أدخل الرمز المرسل إلى $email',
        ),
      );
    });
  }

  @override
  void dispose() {
    for (final controller in _digits) {
      controller.dispose();
    }
    for (final node in _nodes) {
      node.dispose();
    }
    super.dispose();
  }

  String get _email {
    final given = widget.email.trim();
    if (given.isNotEmpty) return given;
    final args = ModalRoute.of(context)?.settings.arguments;
    return args is String ? args.trim() : '';
  }

  String get _code => _digits.map((c) => c.text.trim()).join();

  String _networkMessage() => say(
        context,
        en: 'No internet connection. Please try again.',
        ar: 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.',
      );

  String _verifyFailure(ApiException e) {
    if (e.isNetworkError) return _networkMessage();
    if (e.isRateLimited) {
      return say(
        context,
        en: 'Too many attempts. Please wait a moment and try again.',
        ar: 'محاولات كثيرة. يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
      );
    }
    if (e.statusCode == 410) {
      return say(
        context,
        en: 'This code has expired. Please request a new one.',
        ar: 'انتهت صلاحية الرمز. اطلب رمزاً جديداً.',
      );
    }
    return say(
      context,
      en: 'The code is incorrect. Please check it and try again.',
      ar: 'الرمز غير صحيح. تحقق منه وحاول مرة أخرى.',
    );
  }

  Future<void> _verify() async {
    if (_verifying) return;
    final code = _code;
    if (code.length != 4) {
      AppFeedback.error(
        context,
        say(context, en: 'Enter the 4 digit code', ar: 'أدخل الرمز المكون من 4 أرقام'),
      );
      return;
    }
    setState(() => _verifying = true);
    try {
      final resetToken = await _client.verifyResetCode(email: _email, code: code);
      if (!mounted) return;
      await Navigator.of(context).pushNamed(
        DesignRoutes.resetPassword,
        arguments: resetToken,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      AppFeedback.error(context, _verifyFailure(e));
    } finally {
      if (mounted) setState(() => _verifying = false);
    }
  }

  Future<void> _resendCode() async {
    if (_resending) return;
    final email = _email;
    if (email.isEmpty) {
      AppFeedback.error(
        context,
        say(
          context,
          en: 'There is no email address to send the code to',
          ar: 'لا يوجد بريد إلكتروني لإرسال الرمز إليه',
        ),
      );
      return;
    }
    _resending = true;
    try {
      await _client.resendVerificationCode(email: email);
      if (!mounted) return;
      AppFeedback.success(
        context,
        say(
          context,
          en: 'A new code was sent to your email',
          ar: 'تم إرسال رمز جديد إلى بريدك الإلكتروني',
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      final String message;
      if (e.isRateLimited) {
        message = say(
          context,
          en: 'Please wait a moment before requesting another code.',
          ar: 'يرجى الانتظار قليلاً قبل طلب رمز جديد.',
        );
      } else if (e.isNetworkError) {
        message = _networkMessage();
      } else {
        message = e.message;
      }
      AppFeedback.error(context, message);
    } finally {
      _resending = false;
    }
  }

  Widget _box(int i) {
    final filled = _digits[i].text.isNotEmpty;
    OutlineInputBorder border(Color c) => OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: c, width: 1.4));
    return Expanded(
      child: Padding(
        padding: EdgeInsets.only(left: i == 0 ? 0 : 6, right: i == 3 ? 0 : 6),
        child: SizedBox(
          height: 66,
          child: TextField(
            key: ValueKey('code-$i'),
            controller: _digits[i],
            focusNode: _nodes[i],
            textAlign: TextAlign.center,
            keyboardType: TextInputType.number,
            cursorColor: AuthKit.lavender,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(1)],
            style: AppText.h3Semibold.copyWith(color: AuthKit.white),
            onChanged: (v) {
              if (v.isNotEmpty && i < 3) _nodes[i + 1].requestFocus();
              if (v.isEmpty && i > 0) _nodes[i - 1].requestFocus();
              setState(() {});
            },
            decoration: InputDecoration(
              counterText: '',
              filled: true,
              fillColor: filled ? const Color(0x24C4B5FD) : const Color(0x14FFFFFF),
              contentPadding: EdgeInsets.zero,
              enabledBorder: border(filled ? AuthKit.lavender : const Color(0x1FFFFFFF)),
              focusedBorder: border(AuthKit.white),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final email = _email;
    return AuthBackdrop(
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AuthHeader(
                onBack: () => goBack(context, fallback: DesignRoutes.forgotPassword),
                icon: Icons.mark_email_read_outlined,
                title: say(context, en: 'Verification code', ar: 'رمز التحقق'),
                titleKey: const ValueKey('verify-title'),
                subtitle: email.isEmpty
                    ? say(context, en: 'Enter the 4 digit code we sent to your email.', ar: 'أدخل الرمز المكون من 4 أرقام الذي أرسلناه إلى بريدك.')
                    : say(context, en: 'Enter the 4 digit code we sent to $email.', ar: 'أدخل الرمز المكون من 4 أرقام الذي أرسلناه إلى $email.'),
              ),
              const SizedBox(height: 24),
              AuthCard(
                child: Column(
                  children: [
                    // the digits always run left to right, in Arabic too
                    Directionality(
                      textDirection: TextDirection.ltr,
                      child: Row(children: [for (var i = 0; i < 4; i++) _box(i)]),
                    ),
                    const SizedBox(height: 22),
                    AuthPrimaryButton(
                      key: const ValueKey('onContinueValue'),
                      label: say(context, en: 'Continue', ar: 'متابعة'),
                      busy: _verifying,
                      dim: _code.length != 4,
                      onTap: _verify,
                    ),
                    const SizedBox(height: 6),
                    GestureDetector(
                      key: const ValueKey('onResendCode'),
                      behavior: HitTestBehavior.opaque,
                      onTap: _resendCode,
                      child: SizedBox(
                        height: 48,
                        child: Center(
                          child: Text.rich(
                            TextSpan(
                              style: AppText.b2Regular.copyWith(color: const Color(0xCCFFFFFF)),
                              children: [
                                TextSpan(text: say(context, en: 'Didn’t receive the code? ', ar: 'ما وصلك الرمز؟ ')),
                                TextSpan(
                                  text: say(context, en: 'Resend', ar: 'أعد الإرسال'),
                                  style: AppText.b2Medium.copyWith(color: AuthKit.lavender, decoration: TextDecoration.underline, decorationColor: AuthKit.lavender),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
