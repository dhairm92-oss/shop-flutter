import 'package:flutter/material.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../services/api_client.dart';
import 'auth_kit.dart';
import 'sign_up_screen.dart' show isValidEmail;
import 'verification_code_screen.dart' show createDefaultApiClient;

/// The ForgotPassword screen, built by hand (a design sync never rewrites it): the dark Onboarding look from
/// auth_kit.dart, Arabic and English. It sends a 4 digit code to the e-mail, as before.
class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key, this.apiClient});

  /// Replaceable so tests can run offline.
  final ApiClient? apiClient;

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final TextEditingController _email = TextEditingController();
  late final ApiClient _client = widget.apiClient ?? createDefaultApiClient();
  bool _busy = false;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  String _failureMessage(ApiException error) {
    if (error.isNetworkError) {
      return say(
        context,
        en: 'No internet connection. Please try again.',
        ar: 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.',
      );
    }
    if (error.isRateLimited) {
      return say(
        context,
        en: 'Please wait a moment before requesting another code.',
        ar: 'يرجى الانتظار قليلاً قبل طلب رمز جديد.',
      );
    }
    return error.message;
  }

  Future<void> _sendCode() async {
    if (_busy) return;
    final email = _email.text.trim();
    if (!isValidEmail(email)) {
      AppFeedback.error(
        context,
        say(
          context,
          en: 'Please enter a valid email address',
          ar: 'أدخل بريداً إلكترونياً صحيحاً',
        ),
      );
      return;
    }
    setState(() => _busy = true);
    try {
      await _client.forgotPassword(email: email);
      if (!mounted) return;
      await Navigator.of(context).pushNamed(
        DesignRoutes.verificationCode,
        arguments: email,
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      AppFeedback.error(context, _failureMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthBackdrop(
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AuthHeader(
                onBack: () => goBack(context, fallback: DesignRoutes.login),
                icon: Icons.lock_reset_rounded,
                title: say(context, en: 'Forgot password', ar: 'نسيت كلمة المرور'),
                titleKey: const ValueKey('forgot-title'),
                subtitle: say(
                  context,
                  en: 'Enter your email and we will send you a 4 digit code.',
                  ar: 'أدخل بريدك الإلكتروني وسنرسل لك رمزاً من 4 أرقام.',
                ),
              ),
              const SizedBox(height: 24),
              AuthCard(
                child: Column(
                  children: [
                    AuthField(
                      key: const ValueKey('forgot-email'),
                      controller: _email,
                      label: say(context, en: 'Email', ar: 'البريد الإلكتروني'),
                      hint: say(context, en: 'Enter your email address', ar: 'أدخل بريدك الإلكتروني'),
                      icon: Icons.mail_outline_rounded,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _sendCode(),
                      onChanged: (_) => setState(() {}),
                    ),
                    const SizedBox(height: 20),
                    AuthPrimaryButton(
                      key: const ValueKey('onSendCode'),
                      label: say(context, en: 'Send Code', ar: 'إرسال الرمز'),
                      busy: _busy,
                      dim: _email.text.trim().isEmpty,
                      onTap: _sendCode,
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
