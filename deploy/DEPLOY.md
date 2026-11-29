# نشر المتجر (خطوة بخطوة)

الهدف: السيرفر + لوحة الإدارة على HTTPS (ضروري لتتبع المندوب بالـGPS من التلفون)، وتطبيق APK يتصل فيه.

## ١) اللي بدك إياه
- سيرفر لينكس صغير (VPS) فيه Docker، ٢ جيجا رام تكفي.
- دومين، وفي إعدادات الـDNS سجّلين من نوع A على IP السيرفر: `api.دومينك` و`admin.دومينك`.

## ٢) رفع المشروع وتشغيله
```
git clone <مشروعك> shop-flutter && cd shop-flutter
cp deploy/.env.example deploy/.env      # عدّل القيم (الدومين، كلمات السر)
cd apps/admin && npm install && npm run build && cd ../..
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d --build
```
بعد دقيقة: `https://api.دومينك/api/...` و`https://admin.دومينك` بيشتغلوا، والشهادة بتجي تلقائياً.

قاعدة البيانات والصور بتنحفظ في مساحات تخزين Docker (`shop-data` و`shop-images`) وما بتضيع عند إعادة التشغيل.
**نسخة احتياطية:** `docker run --rm -v deploy_shop-data:/d -v "$PWD":/b alpine cp /d/shop.db /b/shop-backup.db`

## ٣) لوحة الإدارة
لازم تتصل بنفس العنوان (`/api` نسبي). إذا كانت بتستعمل عنوان ثابت `localhost:4000` غيّره قبل `npm run build`.

## ٤) تطبيق الأندرويد (APK)
```
cd apps/mobile
flutter build apk --release --dart-define=API_BASE_URL=https://api.دومينك
```
الملف: `apps/mobile/build/app/outputs/flutter-apk/app-release.apk`

## ٥) صفحة المندوب
رابط المندوب من لوحة الإدارة بيصير `https://api.دومينك/api/courier?t=...` وبهيك بيفتح الـGPS على التلفون.

## ٦) لاحقاً (مش لازم هلق)
- **PostgreSQL:** هلق قاعدة البيانات SQLite وهي تكفي لمتجر صغير. للتحويل: بدّل `provider` في `prisma/schema.prisma` إلى `postgresql`، حط `DATABASE_URL` الجديد، وانقل البيانات.
- **صور على تخزين سحابي (S3/R2):** هلق بتنحفظ على السيرفر بمساحة `shop-images`.
- **إشعارات الدفع (Firebase) والإيميل (Resend):** لسا ما انعملوا. المتغيرات `RESEND_API_KEY` و`MAIL_FROM` جاهزة للإيميل.
