import 'dart:async';

import 'package:flutter/material.dart';

import '../design/feedback.dart';
import '../design/routes.dart';
import '../design/theme.dart';
import '../services/api_client.dart';
import '../services/session_store.dart';
import 'auth_kit.dart';
import 'sign_up_screen.dart';

/// The Login screen, built by hand (a design sync never rewrites it): the dark Onboarding look shared with Sign Up
/// (auth_kit.dart), Arabic and English. The checks and the login calls are the same as before.
class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    this.client,
    this.socialCredential = unconfiguredSocialCredential,
    this.onAuthenticated,
    this.onJoin,
    this.onResetYourPassword,
  });

  final ApiClient? client;
  final SocialCredentialProvider socialCredential;

  /// Called after a successful login: opens the next flow step.
  final ValueChanged<AuthSession>? onAuthenticated;
  final VoidCallback? onJoin;
  final VoidCallback? onResetYourPassword;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final TextEditingController _email = TextEditingController();
  final TextEditingController _secret = TextEditingController();
  late final ApiClient _client = widget.client ?? createDefaultApiClient();
  String? _emailError;
  bool _busy = false;

  @override
  void dispose() {
    _email.dispose();
    _secret.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final email = _email.text.trim();
    final secret = _secret.text;
    if (email.isEmpty || secret.isEmpty) {
      setState(() => _emailError = say(context, en: 'Please enter your email and password', ar: 'أدخل بريدك الإلكتروني وكلمة المرور'));
      return;
    }
    await _run(() => _client.login(email: email, credential: secret));
  }

  Future<void> _social(String provider) async {
    if (_busy) return;
    await _run(() async {
      try {
        final credential = await widget.socialCredential(provider);
        if (credential == null || credential.isEmpty) return null;
        return await _client.loginWithSocial(
          provider: provider,
          providerCredential: credential,
        );
      } on ApiException catch (e) {
        if (e.statusCode != 503) rethrow;
        // provider not configured: a localized notice instead of the raw server text
        if (mounted) {
          AppFeedback.info(context, socialComingSoonMessage(context, provider));
        }
        return null;
      }
    });
  }

  Future<void> _run(Future<AuthSession?> Function() action) async {
    setState(() {
      _busy = true;
      _emailError = null;
    });
    try {
      final session = await action();
      if (!mounted || session == null) return;
      // remembered in the background (never holds up the sign-in)
      unawaited(SessionStore.save(session.jwt, user: session.user));
      AppFeedback.success(context, say(context, en: 'Welcome back!', ar: 'أهلاً بعودتك!'));
      final done = widget.onAuthenticated;
      if (done != null) {
        done(session);
      } else {
        // signed in: the shop opens on Home
        Navigator.of(context).pushNamedAndRemoveUntil(DesignRoutes.homepage, (route) => false);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.statusCode == 503) {
        AppFeedback.info(context, e.message);
      } else if (e.isNetworkError) {
        AppFeedback.error(context, e.message);
      } else {
        setState(() => _emailError = e.message);
        AppFeedback.error(context, e.message);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  bool _hidden = true;

  @override
  Widget build(BuildContext context) {
    final canGoBack = Navigator.of(context).canPop();
    return AuthBackdrop(
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (canGoBack)
                GestureDetector(
                  key: const ValueKey('login-back'),
                  behavior: HitTestBehavior.opaque,
                  onTap: () => Navigator.of(context).maybePop(),
                  child: const SizedBox(width: 44, height: 44, child: Icon(Icons.arrow_back_rounded, size: 24, color: AuthKit.white)),
                )
              else
                const SizedBox(height: 44),
              const SizedBox(height: 8),
              ShaderMask(
                blendMode: BlendMode.srcIn,
                shaderCallback: (rect) => const LinearGradient(colors: [AuthKit.white, AuthKit.lavender, AuthKit.rose], stops: [0.0, 0.65, 1.0]).createShader(rect),
                child: Text(
                  say(context, en: 'Log in to your account', ar: 'سجّل الدخول إلى حسابك'),
                  key: const ValueKey('login-title'),
                  style: AppText.h2Semibold.copyWith(fontSize: 34, fontWeight: FontWeight.w800, color: AuthKit.white, height: 1.15),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                say(context, en: 'We’re happy to see you again.', ar: 'يسعدنا رؤيتك مرة أخرى.'),
                style: AppText.b1Regular.copyWith(color: const Color(0xB3FFFFFF)),
              ),
              const SizedBox(height: 22),
              AuthCard(
                child: Column(
                  children: [
                    AuthField(
                      key: const ValueKey('login-email'),
                      controller: _email,
                      label: say(context, en: 'Email', ar: 'البريد الإلكتروني'),
                      hint: say(context, en: 'Enter your email address', ar: 'أدخل بريدك الإلكتروني'),
                      icon: Icons.mail_outline_rounded,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      error: _emailError,
                      onChanged: (_) {
                        if (_emailError != null) _emailError = null;
                        setState(() {});
                      },
                    ),
                    const SizedBox(height: 16),
                    AuthField(
                      key: const ValueKey('login-password'),
                      controller: _secret,
                      label: say(context, en: 'Password', ar: 'كلمة المرور'),
                      hint: say(context, en: 'Enter your password', ar: 'أدخل كلمة المرور'),
                      icon: Icons.lock_outline_rounded,
                      obscure: _hidden,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => _submit(),
                      onChanged: (_) => setState(() {}),
                      suffix: GestureDetector(
                        key: const ValueKey('togglePassword'),
                        behavior: HitTestBehavior.opaque,
                        onTap: () => setState(() => _hidden = !_hidden),
                        child: Icon(_hidden ? Icons.visibility_off_outlined : Icons.visibility_outlined, size: 20, color: const Color(0x99FFFFFF)),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: GestureDetector(
                        key: const ValueKey('onResetYourPassword'),
                        behavior: HitTestBehavior.opaque,
                        onTap: widget.onResetYourPassword ?? () => Navigator.of(context).pushNamed(DesignRoutes.forgotPassword),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Text(
                            say(context, en: 'Forgot your password?', ar: 'نسيت كلمة المرور؟'),
                            style: AppText.b3Medium.copyWith(color: AuthKit.lavender, decoration: TextDecoration.underline, decorationColor: AuthKit.lavender),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    AuthPrimaryButton(
                      key: const ValueKey('onLogin'),
                      label: say(context, en: 'Log In', ar: 'تسجيل الدخول'),
                      busy: _busy,
                      dim: _email.text.trim().isEmpty || _secret.text.isEmpty,
                      onTap: _submit,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              AuthDivider(text: say(context, en: 'Or', ar: 'أو')),
              const SizedBox(height: 20),
              AuthSocialButton(
                key: const ValueKey('onLoginWithGoogle'),
                label: say(context, en: 'Log In with Google', ar: 'الدخول عبر جوجل'),
                svg: 'assets/figma/signup-logos-google-icon-1fdd14.svg',
                onTap: () => AppFeedback.handOff(context, 'Google', () => _social('google')),
              ),
              const SizedBox(height: 12),
              AuthSocialButton(
                key: const ValueKey('onLoginWithFacebook'),
                label: say(context, en: 'Log In with Facebook', ar: 'الدخول عبر فيسبوك'),
                svg: 'assets/figma/signup-logos-facebook-15d590.svg',
                fill: const Color(0xFF1877F2),
                onTap: () => AppFeedback.handOff(context, 'Facebook', () => _social('facebook')),
              ),
              const SizedBox(height: 22),
              Center(
                child: GestureDetector(
                  key: const ValueKey('onJoin'),
                  behavior: HitTestBehavior.opaque,
                  onTap: widget.onJoin ?? () => Navigator.of(context).pushNamed(DesignRoutes.signUp),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text.rich(
                      TextSpan(
                        style: AppText.b2Regular.copyWith(color: const Color(0xCCFFFFFF)),
                        children: [
                          TextSpan(text: say(context, en: 'Don’t have an account? ', ar: 'ما عندك حساب؟ ')),
                          TextSpan(
                            text: say(context, en: 'Join', ar: 'انضم'),
                            style: AppText.b2Medium.copyWith(color: AuthKit.white, decoration: TextDecoration.underline, decorationColor: AuthKit.white),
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
      ),
    );
  }
}
