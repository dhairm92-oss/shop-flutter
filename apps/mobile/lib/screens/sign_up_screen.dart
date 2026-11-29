import 'dart:math';

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../design/feedback.dart';
import '../design/theme.dart';
import '../services/api_client.dart';
import '../services/session_store.dart';
import '../design/routes.dart';
import 'auth_kit.dart';

/// Returns the credential issued by a social provider (`google` or `facebook`),
/// or null when the user closed the provider window.
typedef SocialCredentialProvider = Future<String?> Function(String provider);

/// Default provider used until a provider SDK is wired: reports "not configured".
Future<String?> unconfiguredSocialCredential(String provider) {
  throw const ApiException(
    'Social sign-in is not configured yet.',
    statusCode: 503,
  );
}

/// The "coming soon" notice for [provider] (`google` or `facebook`) in the app's language.
String socialComingSoonMessage(BuildContext context, String provider) {
  if (provider == 'facebook') {
    return say(
      context,
      en: 'Signing in with Facebook is coming soon.',
      ar: 'تسجيل الدخول عبر فيسبوك سيتوفر قريباً.',
    );
  }
  return say(
    context,
    en: 'Signing in with Google is coming soon.',
    ar: 'تسجيل الدخول عبر جوجل سيتوفر قريباً.',
  );
}

/// Builds the [ApiClient] used by the auth screens, with a persisted device id.
ApiClient createDefaultApiClient() {
  return ApiClient(deviceIdProvider: _loadDeviceId);
}

Future<String> _loadDeviceId() async {
  const key = 'device_id';
  final prefs = await SharedPreferences.getInstance();
  final existing = prefs.getString(key);
  if (existing != null && existing.isNotEmpty) return existing;
  final random = Random.secure();
  final created = List.generate(
    16,
    (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
  ).join();
  await prefs.setString(key, created);
  return created;
}

final RegExp _emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

/// True when [value] looks like an e-mail address.
bool isValidEmail(String value) => _emailPattern.hasMatch(value.trim());

/// The SignUp screen, built by hand (a design sync never rewrites it): the dark Onboarding look, a frosted card with
/// the form, Arabic and English. The checks and the sign-up calls are the same as before.
class SignUpScreen extends StatefulWidget {
  const SignUpScreen({
    super.key,
    this.client,
    this.socialCredential = unconfiguredSocialCredential,
    this.onAuthenticated,
    this.onLogIn,
  });

  final ApiClient? client;
  final SocialCredentialProvider socialCredential;

  /// Called after a successful sign-up or social sign-in: opens the next flow step.
  final ValueChanged<AuthSession>? onAuthenticated;
  final VoidCallback? onLogIn;

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _secret = TextEditingController();
  late final ApiClient _client = widget.client ?? createDefaultApiClient();
  String? _emailError;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _secret.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final name = _name.text.trim();
    final email = _email.text.trim();
    final secret = _secret.text;
    if (name.isEmpty) {
      AppFeedback.error(context, say(context, en: 'Please enter your full name.', ar: 'أدخل اسمك الكامل.'));
      return;
    }
    if (!isValidEmail(email)) {
      setState(() => _emailError = say(context, en: 'Please enter a valid email address', ar: 'أدخل بريداً إلكترونياً صحيحاً'));
      return;
    }
    if (secret.length < 8) {
      AppFeedback.error(context, say(context, en: 'Password must be at least 8 characters.', ar: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'));
      return;
    }
    await _run(
      () => _client.signUp(name: name, email: email, credential: secret),
    );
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
    setState(() => _busy = true);
    try {
      final session = await action();
      if (!mounted || session == null) return;
      // remembered in the background (never holds up the sign-in)
      unawaited(SessionStore.save(session.jwt, user: session.user));
      AppFeedback.success(context, say(context, en: 'Account created. Welcome!', ar: 'تم إنشاء حسابك. أهلاً بك!'));
      final done = widget.onAuthenticated;
      if (done != null) {
        done(session);
      } else {
        // signed up: the shop opens on Home
        Navigator.of(context).pushNamedAndRemoveUntil(DesignRoutes.homepage, (route) => false);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.statusCode == 503) {
        AppFeedback.info(context, e.message);
      } else {
        AppFeedback.error(context, e.message);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _showLegal(String slug) async {
    try {
      final doc = await _client.getLegalDoc(slug);
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(doc.title),
          content: SingleChildScrollView(child: Text(doc.content)),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: Text(say(context, en: 'Close', ar: 'إغلاق')),
            ),
          ],
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      AppFeedback.error(context, e.message);
    }
  }

  bool _hidden = true;

  Widget _legalLink(String text, String slug, Key key) => GestureDetector(
    key: key,
    behavior: HitTestBehavior.opaque,
    onTap: () => _showLegal(slug),
    child: Text(text, style: AppText.b3Medium.copyWith(color: AuthKit.lavender, decoration: TextDecoration.underline, decorationColor: AuthKit.lavender)),
  );

  @override
  Widget build(BuildContext context) {
    final soft = AppText.b3Regular.copyWith(color: const Color(0xB3FFFFFF));
    final ready = _name.text.trim().isNotEmpty && _email.text.trim().isNotEmpty && _secret.text.isNotEmpty;
    return AuthBackdrop(
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              GestureDetector(
                key: const ValueKey('signup-back'),
                behavior: HitTestBehavior.opaque,
                onTap: () => Navigator.of(context).maybePop(),
                child: const SizedBox(width: 44, height: 44, child: Icon(Icons.arrow_back_rounded, size: 24, color: AuthKit.white)),
              ),
              const SizedBox(height: 8),
              ShaderMask(
                blendMode: BlendMode.srcIn,
                shaderCallback: (rect) => const LinearGradient(colors: [AuthKit.white, AuthKit.lavender, AuthKit.rose], stops: [0.0, 0.65, 1.0]).createShader(rect),
                child: Text(
                  say(context, en: 'Create an account', ar: 'إنشاء حساب'),
                  key: const ValueKey('signup-title'),
                  style: AppText.h2Semibold.copyWith(fontSize: 34, fontWeight: FontWeight.w800, color: AuthKit.white, height: 1.15),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                say(context, en: 'Let’s create your account.', ar: 'هيا ننشئ حسابك.'),
                style: AppText.b1Regular.copyWith(color: const Color(0xB3FFFFFF)),
              ),
              const SizedBox(height: 22),
              AuthCard(
                child: Column(
                  children: [
                    AuthField(
                      key: const ValueKey('signup-name'),
                      controller: _name,
                      label: say(context, en: 'Full Name', ar: 'الاسم الكامل'),
                      hint: say(context, en: 'Enter your full name', ar: 'أدخل اسمك الكامل'),
                      icon: Icons.person_outline_rounded,
                      textInputAction: TextInputAction.next,
                      onChanged: (_) => setState(() {}),
                    ),
                    const SizedBox(height: 16),
                    AuthField(
                      key: const ValueKey('signup-email'),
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
                      key: const ValueKey('signup-password'),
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
                    const SizedBox(height: 14),
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 4,
                      runSpacing: 4,
                      children: [
                        Text(say(context, en: 'By signing up you agree to our', ar: 'بتسجيلك فأنت توافق على'), style: soft),
                        _legalLink(say(context, en: 'Terms', ar: 'الشروط'), 'terms', const ValueKey('onTerms')),
                        Text(say(context, en: ',', ar: '،'), style: soft),
                        _legalLink(say(context, en: 'Privacy Policy', ar: 'سياسة الخصوصية'), 'privacy', const ValueKey('onPrivacyPolicy')),
                        Text(say(context, en: 'and', ar: 'و'), style: soft),
                        _legalLink(say(context, en: 'Cookie Use', ar: 'ملفات الارتباط'), 'cookies', const ValueKey('onCookieUse')),
                      ],
                    ),
                    const SizedBox(height: 18),
                    AuthPrimaryButton(
                      key: const ValueKey('onCreateAnAccount'),
                      label: say(context, en: 'Create an Account', ar: 'إنشاء حساب'),
                      busy: _busy,
                      dim: !ready,
                      onTap: _submit,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),
              AuthDivider(text: say(context, en: 'Or', ar: 'أو')),
              const SizedBox(height: 20),
              AuthSocialButton(
                key: const ValueKey('onSignUpWithGoogle'),
                label: say(context, en: 'Sign Up with Google', ar: 'التسجيل عبر جوجل'),
                svg: 'assets/figma/signup-logos-google-icon-1fdd14.svg',
                onTap: () => AppFeedback.handOff(context, 'Google', () => _social('google')),
              ),
              const SizedBox(height: 12),
              AuthSocialButton(
                key: const ValueKey('onSignUpWithFacebook'),
                label: say(context, en: 'Sign Up with Facebook', ar: 'التسجيل عبر فيسبوك'),
                svg: 'assets/figma/signup-logos-facebook-15d590.svg',
                fill: const Color(0xFF1877F2),
                onTap: () => AppFeedback.handOff(context, 'Facebook', () => _social('facebook')),
              ),
              const SizedBox(height: 22),
              Center(
                child: GestureDetector(
                  key: const ValueKey('onLogIn'),
                  behavior: HitTestBehavior.opaque,
                  onTap: widget.onLogIn ?? () => Navigator.of(context).pushNamed(DesignRoutes.login),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text.rich(
                      TextSpan(
                        style: AppText.b2Regular.copyWith(color: const Color(0xCCFFFFFF)),
                        children: [
                          TextSpan(text: say(context, en: 'Already have an account? ', ar: 'عندك حساب؟ ')),
                          TextSpan(
                            text: say(context, en: 'Log In', ar: 'سجّل دخول'),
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
