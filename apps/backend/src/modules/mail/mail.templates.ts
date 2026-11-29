import { ResetEmailContent, ResetEmailParams } from './mail.types';

const BRAND_NAME = 'متجر الأزياء العصري | Modern Fashion Store';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildText(code: string, minutes: number): string {
  return [
    BRAND_NAME,
    '',
    `رمز استعادة كلمة السر: ${code}`,
    `ينتهي الرمز خلال ${minutes} دقيقة. إذا لم تطلب ذلك فتجاهل هذه الرسالة.`,
    '',
    `Your password reset CODE: ${code}`,
    `The code expires in ${minutes} minutes. If you did not request it, ignore this message.`
  ].join('\n');
}

function buildHtml(code: string, minutes: number): string {
  const safeCode = escapeHtml(code);
  return [
    '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">',
    `<h2 style="margin:0 0 16px;color:#111827">${escapeHtml(BRAND_NAME)}</h2>`,
    '<div dir="rtl" style="text-align:right;margin-bottom:16px">',
    '<p>رمز استعادة كلمة السر الخاص بك:</p>',
    `<p style="font-size:28px;letter-spacing:6px;font-weight:bold;color:#111827">${safeCode}</p>`,
    `<p>ينتهي الرمز خلال ${minutes} دقيقة. إذا لم تطلب ذلك فتجاهل هذه الرسالة.</p>`,
    '</div>',
    '<hr style="border:none;border-top:1px solid #e5e7eb" />',
    '<div dir="ltr" style="text-align:left;margin-top:16px">',
    '<p>Your password reset code:</p>',
    `<p style="font-size:28px;letter-spacing:6px;font-weight:bold;color:#111827">${safeCode}</p>`,
    `<p>The code expires in ${minutes} minutes. If you did not request it, ignore this message.</p>`,
    '</div>',
    '</div>'
  ].join('');
}

export function buildResetEmail(params: ResetEmailParams): ResetEmailContent {
  const minutes = Math.max(1, Math.round(params.expiresInMinutes));
  return {
    subject: 'رمز استعادة كلمة السر | Password reset code',
    html: buildHtml(params.code, minutes),
    text: buildText(params.code, minutes)
  };
}
