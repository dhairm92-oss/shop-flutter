import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/account_routes.dart';
import '../design/feedback.dart';
import '../design/theme.dart';
import 'account_page.dart';
import 'support_info.dart';

class _Msg {
  const _Msg({required this.text, required this.mine, required this.time});

  final String text;
  final bool mine;
  final DateTime time;
}

/// Customer Service: a chat with the shop. There is no live agent behind it yet, so the first answer says so
/// plainly (it is automated) and tells the customer the team replies by email. The messages stay on this
/// screen only; the phone icon copies the shop's phone (or email when there is no phone).
class CustomerServiceScreen extends StatefulWidget {
  const CustomerServiceScreen({super.key});

  static const String route = AccountRoutes.customerService;

  @override
  State<CustomerServiceScreen> createState() => _CustomerServiceScreenState();
}

class _CustomerServiceScreenState extends State<CustomerServiceScreen> {
  final TextEditingController _input = TextEditingController();
  final ScrollController _scroll = ScrollController();
  final List<_Msg> _messages = <_Msg>[];
  bool _greeted = false;
  bool _autoReplied = false;
  Timer? _timer;

  @override
  void dispose() {
    _timer?.cancel();
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_greeted) return;
    _greeted = true;
    _messages.add(_Msg(text: say(context, en: 'Hello! How can we help you today?', ar: 'مرحباً! كيف نقدر نساعدك اليوم؟'), mine: false, time: DateTime.now()));
  }

  void _send() {
    final text = _input.text.trim();
    if (text.isEmpty) return;
    setState(() => _messages.add(_Msg(text: text, mine: true, time: DateTime.now())));
    _input.clear();
    _toEnd();
    if (_autoReplied) return;
    _autoReplied = true;
    _timer = Timer(const Duration(milliseconds: 700), () {
      if (!mounted) return;
      final where = SupportInfo.email.isNotEmpty ? SupportInfo.email : '';
      setState(
        () => _messages.add(
          _Msg(
            text: say(
              context,
              en: 'Automated reply: we received your message. Our team will answer you by email${where.isEmpty ? '' : ' ($where)'}.',
              ar: 'رد آلي: وصلتنا رسالتك، وسيجيبك فريقنا عبر البريد${where.isEmpty ? '' : ' ($where)'}.',
            ),
            mine: false,
            time: DateTime.now(),
          ),
        ),
      );
      _toEnd();
    });
  }

  void _toEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients) return;
      _scroll.animateTo(_scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 200), curve: Curves.easeOut);
    });
  }

  Future<void> _contact() async {
    final value = SupportInfo.phone.isNotEmpty ? SupportInfo.phone : SupportInfo.email;
    if (value.isEmpty) {
      AppFeedback.info(context, say(context, en: 'No contact details yet', ar: 'لا توجد بيانات تواصل بعد'));
      return;
    }
    await Clipboard.setData(ClipboardData(text: value));
    if (!mounted) return;
    AppFeedback.success(context, say(context, en: 'Copied', ar: 'تم النسخ'));
  }

  String _time(DateTime t) {
    final h = t.hour % 12 == 0 ? 12 : t.hour % 12;
    final m = t.minute.toString().padLeft(2, '0');
    return '$h:$m ${t.hour >= 12 ? 'pm' : 'am'}';
  }

  @override
  Widget build(BuildContext context) {
    AppColors.sync(context);
    final ink = themed(AppColors.primary900);
    final grey = themed(AppColors.primary500);
    final empty = _input.text.trim().isEmpty;
    return AccountPage(
      title: say(context, en: 'Customer Service', ar: 'خدمة العملاء'),
      controller: _scroll,
      action: GestureDetector(
        key: const ValueKey('chat-contact'),
        behavior: HitTestBehavior.opaque,
        onTap: _contact,
        child: Icon(Icons.phone_outlined, size: 24, color: ink),
      ),
      footer: Row(
        children: [
          Expanded(
            child: TextField(
              key: const ValueKey('chat-input'),
              controller: _input,
              minLines: 1,
              maxLines: 2,
              textInputAction: TextInputAction.send,
              onSubmitted: (_) => _send(),
              onChanged: (_) => setState(() {}),
              style: AppText.b2Regular.copyWith(color: ink),
              decoration: InputDecoration(
                hintText: say(context, en: 'Write your message...', ar: 'اكتب رسالتك...'),
                hintStyle: AppText.b2Regular.copyWith(color: themed(AppColors.primary200)),
                contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AppRadii.lg), borderSide: BorderSide(color: themed(AppColors.primary100))),
                focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(AppRadii.lg), borderSide: BorderSide(color: ink)),
              ),
            ),
          ),
          const SizedBox(width: 12),
          GestureDetector(
            key: const ValueKey('chat-send'),
            behavior: HitTestBehavior.opaque,
            onTap: empty ? () => AppFeedback.info(context, say(context, en: 'Voice messages are coming soon', ar: 'الرسائل الصوتية قريباً')) : _send,
            child: Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(color: ink, borderRadius: BorderRadius.circular(AppRadii.lg)),
              child: Icon(empty ? Icons.mic_none_rounded : Icons.send_rounded, size: 22, color: const Color(0xFFFFFFFF)),
            ),
          ),
        ],
      ),
      children: [
        Center(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            decoration: BoxDecoration(color: themed(AppColors.primary100), borderRadius: BorderRadius.circular(AppRadii.md)),
            child: Text(say(context, en: 'Today', ar: 'اليوم'), style: AppText.b3Regular.copyWith(color: grey)),
          ),
        ),
        const SizedBox(height: 16),
        for (var i = 0; i < _messages.length; i++) _bubble(context, i, _messages[i]),
      ],
    );
  }

  Widget _bubble(BuildContext context, int index, _Msg m) {
    final ink = themed(AppColors.primary900);
    final bg = m.mine ? ink : themed(AppColors.primary100);
    final fg = m.mine ? const Color(0xFFFFFFFF) : ink;
    return Padding(
      key: ValueKey('chat-msg-$index'),
      padding: const EdgeInsets.only(bottom: 12),
      child: Align(
        alignment: m.mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.72),
          child: Column(
            crossAxisAlignment: m.mine ? CrossAxisAlignment.end : CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(AppRadii.xl - 4)),
                child: Text(m.text, style: AppText.b2Regular.copyWith(color: fg)),
              ),
              const SizedBox(height: 4),
              Text(_time(m.time), style: AppText.b3Regular.copyWith(color: themed(AppColors.primary400))),
            ],
          ),
        ),
      ),
    );
  }
}
