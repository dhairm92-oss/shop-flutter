import 'package:flutter/material.dart';

import '../core/navigation.dart';
import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';
import '../services/api_client.dart';
import 'auth_kit.dart';
import 'verification_code_screen.dart';

/// Minimum accepted length of a new password.
const int minPasswordLength = 8;

/// The ResetPassword screen, built by hand (a design sync never rewrites it): the dark Onboarding look from
/// auth_kit.dart, Arabic and English, and a "Password Changed!" card at the end.
///
/// The short-lived reset reference returned by verify-reset-code is passed by the previous screen as the
/// route argument (a String, or a Map holding `resetToken`); [resetCode] overrides it when given.
class ResetPasswordScreen extends StatefulWidget {
  const ResetPasswordScreen({super.key, this.resetCode = '', this.apiClient});

  final String resetCode;
  final ApiClient? apiClient;

  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  late final ApiClient _client = widget.apiClient ?? createDefaultApiClient();
  final TextEditingController _password = TextEditingController();
  final TextEditingController _confirm = TextEditingController();
  bool _submitting = false;

  /// true once the password was changed: the "Password Changed!" card shows
  bool _changed = false;

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  /// The reset reference: the constructor value, else the route argument.
  String _resetRef() {
    if (widget.resetCode.isNotEmpty) return widget.resetCode;
    final args = ModalRoute.of(context)?.settings.arguments;
    if (args is String) return args;
    if (args is Map) {
      final value = args['resetToken'];
      if (value is String) return value;
    }
    return '';
  }

  void _notify(String message) {
    if (!mounted) return;
    AppFeedback.error(context, message);
  }

  String? _validationError(String resetRef) {
    if (resetRef.isEmpty) {
      return say(
        context,
        ar: 'رمز الاستعادة غير موجود، اطلب رمزاً جديداً',
        en: 'The reset code is missing, please request a new one',
      );
    }
    final value = _password.text;
    if (value.length < minPasswordLength) {
      return say(
        context,
        ar: 'يجب ألا تقل كلمة السر عن $minPasswordLength أحرف',
        en: 'Password must be at least $minPasswordLength characters',
      );
    }
    if (value != _confirm.text) {
      return say(
        context,
        ar: 'كلمتا السر غير متطابقتين',
        en: 'The passwords do not match',
      );
    }
    return null;
  }

  String _failureMessage(ApiException error) {
    if (error.isNetworkError) {
      return say(
        context,
        ar: 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.',
        en: 'No internet connection. Please try again.',
      );
    }
    if (error.isRateLimited) {
      return say(
        context,
        ar: 'يرجى الانتظار قليلاً قبل المحاولة مرة أخرى.',
        en: 'Please wait a moment before trying again.',
      );
    }
    final status = error.statusCode;
    if (status == 400 || status == 401 || status == 403 || status == 410) {
      return say(
        context,
        ar: 'انتهت صلاحية رمز الاستعادة، اطلب رمزاً جديداً',
        en: 'The reset code is invalid or has expired, please request a new one',
      );
    }
    return error.message;
  }

  Future<void> _submit() async {
    if (_submitting) return;
    final resetRef = _resetRef();
    final error = _validationError(resetRef);
    if (error != null) {
      _notify(error);
      return;
    }
    setState(() => _submitting = true);
    try {
      await _client.resetPassword(
        resetCode: resetRef,
        newCredential: _password.text,
      );
      if (!mounted) return;
      setState(() => _changed = true);
    } on ApiException catch (e) {
      _notify(_failureMessage(e));
    } catch (_) {
      _notify(say(
        context,
        ar: 'تعذر تغيير كلمة السر، حاول مرة أخرى',
        en: 'Could not change the password, please try again',
      ));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  bool _hidden = true;

  @override
  Widget build(BuildContext context) {
    final eye = GestureDetector(
      key: const ValueKey('togglePassword'),
      behavior: HitTestBehavior.opaque,
      onTap: () => setState(() => _hidden = !_hidden),
      child: Icon(_hidden ? Icons.visibility_off_outlined : Icons.visibility_outlined, size: 20, color: const Color(0x99FFFFFF)),
    );
    return AuthBackdrop(
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
          child: _changed ? _success(context) : _form(context, eye),
        ),
      ),
    );
  }

  Widget _form(BuildContext context, Widget eye) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        AuthHeader(
          onBack: () => goBack(context, fallback: DesignRoutes.login),
          icon: Icons.password_rounded,
          title: say(context, en: 'Reset password', ar: 'إعادة تعيين كلمة المرور'),
          titleKey: const ValueKey('reset-title'),
          subtitle: say(
            context,
            en: 'Choose a new password of at least $minPasswordLength characters.',
            ar: 'اختر كلمة مرور جديدة من $minPasswordLength أحرف على الأقل.',
          ),
        ),
        const SizedBox(height: 24),
        AuthCard(
          child: Column(
            children: [
              AuthField(
                key: const ValueKey('reset-password'),
                controller: _password,
                label: say(context, en: 'New password', ar: 'كلمة المرور الجديدة'),
                hint: say(context, en: 'Enter a new password', ar: 'أدخل كلمة المرور الجديدة'),
                icon: Icons.lock_outline_rounded,
                obscure: _hidden,
                textInputAction: TextInputAction.next,
                onChanged: (_) => setState(() {}),
                suffix: eye,
              ),
              const SizedBox(height: 16),
              AuthField(
                key: const ValueKey('reset-confirm'),
                controller: _confirm,
                label: say(context, en: 'Confirm password', ar: 'تأكيد كلمة المرور'),
                hint: say(context, en: 'Enter it again', ar: 'أدخلها مرة أخرى'),
                icon: Icons.lock_outline_rounded,
                obscure: _hidden,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _submit(),
                onChanged: (_) => setState(() {}),
              ),
              const SizedBox(height: 20),
              AuthPrimaryButton(
                key: const ValueKey('onContinueValue'),
                label: say(context, en: 'Continue', ar: 'متابعة'),
                busy: _submitting,
                dim: _password.text.isEmpty || _confirm.text.isEmpty,
                onTap: _submit,
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _success(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 80),
      child: AuthCard(
        child: Column(
          children: [
            const SizedBox(height: 8),
            Container(
              width: 84,
              height: 84,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: const LinearGradient(colors: [Color(0xFF34D399), Color(0xFF22D3EE)], begin: Alignment.topLeft, end: Alignment.bottomRight),
                boxShadow: const [BoxShadow(color: Color(0x6634D399), blurRadius: 36)],
              ),
              child: const Icon(Icons.check_rounded, size: 46, color: AuthKit.white),
            ),
            const SizedBox(height: 22),
            Text(
              say(context, en: 'Password Changed!', ar: 'تم تغيير كلمة المرور!'),
              textAlign: TextAlign.center,
              style: AppText.h4Semibold.copyWith(color: AuthKit.white),
            ),
            const SizedBox(height: 8),
            Text(
              say(context, en: 'You can log in with your new password now.', ar: 'تقدر تسجّل الدخول بكلمة مرورك الجديدة الآن.'),
              textAlign: TextAlign.center,
              style: AppText.b2Regular.copyWith(color: const Color(0xB3FFFFFF)),
            ),
            const SizedBox(height: 24),
            AuthPrimaryButton(
              key: const ValueKey('onLogin'),
              label: say(context, en: 'Login', ar: 'تسجيل الدخول'),
              onTap: () => Navigator.of(context).pushNamedAndRemoveUntil(DesignRoutes.login, (route) => false),
            ),
          ],
        ),
      ),
    );
  }
}
