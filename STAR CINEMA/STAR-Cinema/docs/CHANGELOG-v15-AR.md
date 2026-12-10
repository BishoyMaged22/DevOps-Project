# STAR Cinema v15 | سجل التعديلات

## إصلاحات وإضافات

1. إضافة Kubernetes manifests مخصصة لـAWS/K3s في `k8s-aws/`، بدون Database Deployment لأن قاعدة البيانات هي Amazon RDS.
2. إضافة Backend Service باسم `backend` على ClusterIP/3000، وهو الاسم الذي يستخدمه Nginx في الـFrontend reverse proxy.
3. إضافة Frontend NodePort `30080` مع الحفاظ على Deployment names والـlabels المستخدمة في الكلاستر الحالي.
4. ضبط ConfigMap للـRDS endpoint وقاعدة `star_cinema`، مع سحب DB credentials وJWT secret من Kubernetes Secrets الموجودة.
5. إضافة/تجميع HPA للـFrontend والـBackend (min 2, max 5, CPU 75%) وNetworkPolicies للاتصالات المطلوبة.
6. تحسين Nginx SPA fallback حتى تعمل مسارات React المباشرة مثل `/booking` و`/bookings` و`/admin` بعد refresh، مع منع caching لملف `index.html`.
7. إضافة `GET /api/admin/bookings` محمي بصلاحية Admin، لعرض أحدث 500 حجز مع بيانات العميل والفيلم والموعد والمقعد والسعر والحالة.
8. إضافة جدول عرض الحجوزات إلى صفحة Admin مع زر Refresh.
9. إضافة جدول `cinema_admins` إلى schema للمشاريع الجديدة.
10. توسيع smoke test للتحقق من مسارات SPA وصلاحيات endpoint الجديد.

## توضيح سلوك البيانات

- `My bookings` يعرض حجوزات المستخدم الذي سجل دخوله فقط.
- صفحة Admin تعرض جميع الحجوزات.
- لا يتم إدخال حجوزات تجريبية تلقائيًا في RDS. إذا كان جدول `bookings` فارغًا فلن تظهر حجوزات حتى ينفّذ مستخدم عملية حجز ناجحة.
- `/booking` مسار React داخل SPA، وليس مطلوبًا وجود ملف `booking.html` في Nginx document root.

## Image tags

الإصدار المقترح للنشر: `15` في ECR. ابْنِ الصورتين من مجلدي `frontend/` و`backend/` ثم ادفعهما قبل تطبيق `k8s-aws/`.
