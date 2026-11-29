// Arabic for the texts that come straight from the design (the generated views).
// A text that is not in the table stays as it is, so a new design text never breaks a screen:
// add its Arabic here. Texts the user typed or the server sent are never in the table.
// Use TrText exactly like Text: TrText('Login', style: ...).
import 'package:flutter/material.dart';

class TrText extends StatelessWidget {
  const TrText(
    this.data, {
    super.key,
    this.style,
    this.textAlign,
    this.softWrap,
    this.overflow,
    this.maxLines,
  });

  final String data;
  final TextStyle? style;
  final TextAlign? textAlign;
  final bool? softWrap;
  final TextOverflow? overflow;
  final int? maxLines;

  @override
  Widget build(BuildContext context) {
    final arabic = Localizations.maybeLocaleOf(context)?.languageCode == 'ar';
    return Text(
      arabic ? (UiTexts.ar[data] ?? data) : data,
      style: style,
      textAlign: textAlign,
      softWrap: softWrap,
      overflow: overflow,
      maxLines: maxLines,
    );
  }
}

class UiTexts {
  UiTexts._();

  static const Map<String, String> ar = {
    "Account": "الحساب",
    "When you add products, they’ll appear here.": "المنتجات اللي تضيفها رح تظهر هون.",
    "Add": "إضافة",
    "Add New Address": "إضافة عنوان جديد",
    "Add to Cart": "أضف إلى السلة",
    "Address": "العنوان",
    "Address Nickname": "اسم العنوان",
    "All": "الكل",
    "Allow": "سماح",
    "Apartment": "شقة",
    "App Updates": "تحديثات التطبيق",
    "Apply": "تطبيق",
    "Apply Filters": "تطبيق الفلاتر",
    "Cahback": "استرداد نقدي",
    "Cart": "السلة",
    "Casual clothes": "ملابس كاجوال",
    "Choose size": "اختر المقاس",
    "Clear all": "مسح الكل",
    "Continue": "متابعة",
    "Cookie Use": "استخدام ملفات الارتباط",
    "Create an Account": "إنشاء حساب",
    "Create an account": "إنشاء حساب",
    "Default": "افتراضي",
    "Define yourself in your unique way.": "عبّر عن نفسك بأسلوبك الخاص.",
    "Details": "التفاصيل",
    "Discover": "اكتشف",
    "Don’t Allow": "عدم السماح",
    "Email": "البريد الإلكتروني",
    "Enter 4 Digit Code": "أدخل الرمز المكوّن من 4 أرقام",
    "Enter your email for the verification process. We will send 4 digits code to your email.":
        "أدخل بريدك الإلكتروني لعملية التحقق. سنرسل رمزًا من 4 أرقام إلى بريدك.",
    "Filters": "الفلاتر",
    "Forgot password": "نسيت كلمة المرور",
    "Full Address": "العنوان الكامل",
    "Full Name": "الاسم الكامل",
    "Get Started": "ابدأ الآن",
    "Go To Checkout": "الانتقال إلى الدفع",
    "Home": "الرئيسية",
    "Hoodie": "هودي",
    "It’s great to see you again.": "يسعدنا رؤيتك مرة أخرى.",
    "Jeans": "جينز",
    "Join": "انضم",
    "Let’s create your account.": "هيا ننشئ حسابك.",
    "Log In": "تسجيل الدخول",
    "Login": "تسجيل الدخول",
    "Login to your account": "سجّل الدخول إلى حسابك",
    "Login with Facebook": "الدخول عبر فيسبوك",
    "Login with Google": "الدخول عبر جوجل",
    "Make this as a default address": "اجعله العنوان الافتراضي",
    "Most Relevant": "الأكثر صلة",
    "My Cart": "سلتي",
    "New Address": "عنوان جديد",
    "New Tips Available": "نصائح جديدة متاحة",
    "Nike shoes black": "حذاء نايك أسود",
    "No Results Found!": "لا توجد نتائج!",
    "Notifications": "الإشعارات",
    "Office": "المكتب",
    "Or": "أو",
    "Parent’s House": "بيت الأهل",
    "Password": "كلمة المرور",
    "Password Changed!": "تم تغيير كلمة المرور!",
    "Payments": "المدفوعات",
    "Please enter valid email address": "يرجى إدخال بريد إلكتروني صحيح",
    "Price": "السعر",
    "Price: High - Low": "السعر: من الأعلى إلى الأقل",
    "Price: Low - High": "السعر: من الأقل إلى الأعلى",
    "Privacy Policy": "سياسة الخصوصية",
    "Promo & Discounts": "العروض والخصومات",
    "REGULAR FIT COLOR BLOCK": "قميص عادي بألوان متداخلة",
    "REGULAR FIT V-NECK": "قميص عادي برقبة V",
    "Recent Searches": "عمليات البحث الأخيرة",
    "Regular Fit Black": "قميص عادي أسود",
    "Regular Fit Polo": "بولو عادي",
    "Regular Fit Slogan": "قميص عادي بشعار",
    "Regular Fit V-Neck": "قميص عادي برقبة V",
    "Relevance": "الأكثر صلة",
    "Resend code": "إعادة إرسال الرمز",
    "Reset Password": "إعادة تعيين كلمة المرور",
    "Reset your password": "أعد تعيين كلمة المرور",
    "Reviews": "التقييمات",
    "Saved": "المحفوظات",
    "Saved Address": "العنوان المحفوظ",
    "Saved Items": "العناصر المحفوظة",
    "Search": "بحث",
    "Send Code": "إرسال الرمز",
    "Set the new password for your account so you can login and access all the features.":
        "اختر كلمة مرور جديدة لحسابك لتتمكن من تسجيل الدخول واستخدام كل المزايا.",
    "Shipping fee": "رسوم الشحن",
    "Shoes": "أحذية",
    "Sign Up with Facebook": "التسجيل عبر فيسبوك",
    "Sign Up with Google": "التسجيل عبر جوجل",
    "Size L": "المقاس L",
    "Size M": "المقاس M",
    "Sound": "الصوت",
    "Special Offers": "عروض خاصة",
    "Sub-total": "المجموع الفرعي",
    "Terms": "الشروط",
    "Today": "اليوم",
    "Total": "الإجمالي",
    "Tshirts": "تيشيرتات",
    "V-neck tshirt": "تيشيرت برقبة V",
    "VAT (%)": "الضريبة (%)",
    "Vibrate": "اهتزاز",
    "Winter clothes": "ملابس شتوية",
    "Yesterday": "أمس",
    "Your Cart Is Empty!": "سلتك فارغة!",
  };
}
