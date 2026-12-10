# STAR Cinema | AWS + K3s release 15

مشروع حجز سينما Full-Stack يتكون من React/Vite Frontend وNode.js/Express Backend وMySQL على Amazon RDS. في بيئة AWS الحالية يتم تشغيل التطبيق على K3s، بينما تظل قاعدة البيانات خارج Kubernetes على RDS.

## المكونات

| Component | Technology | Runtime |
|---|---|---|
| Frontend | React 19 + Vite | Nginx :80 |
| Backend | Node.js + Express + mysql2 | :3000 |
| Database | MySQL | Amazon RDS :3306 |
| Orchestration | K3s | Namespace `star-cinema` |
| Image registry | Amazon ECR | `star-cinema-frontend`, `star-cinema-backend` |

## الوظائف الموجودة

### Customer
- تسجيل حساب وتسجيل الدخول.
- تصفح الأفلام ومواعيد العرض.
- اختيار المقاعد من خريطة 8 صفوف × 10 مقاعد.
- تأكيد حجز مقعد أو مجموعة مقاعد داخل Transaction واحدة.
- منع حجز نفس المقعد مرتين.
- عرض حجوزات المستخدم الحالي من `My bookings`.
- إلغاء حجز المستخدم وإتاحة المقعد مرة أخرى.

### Admin
- صلاحيات Admin منفصلة عن حساب العميل.
- إضافة أفلام ومواعيد عرض.
- عرض جميع الحجوزات مع بيانات العميل والفيلم والموعد والمقعد والسعر والحالة.
- API عرض الحجوزات محمية بصلاحية Admin، مع حد أقصى 500 أحدث حجز.

## ملاحظة مهمة عن صفحة الحجز

`/booking` ليست ملفًا منفصلًا اسمه `booking.html`. التطبيق مبني كـReact Single Page Application. المسار موجود في `frontend/src/main.jsx`، ومكوّن الصفحة في `frontend/src/Booking.jsx`. إعداد Nginx يعيد `index.html` للمسارات الأمامية مثل `/booking` و`/bookings` و`/admin`، ويحوّل `/api/` إلى Kubernetes Service اسمها `backend`.

## نشر AWS الحالي

ملفات النشر المناسبة لـAWS موجودة في `k8s-aws/`، ودليل الأوامر الكامل في [`k8s-aws/README-K8S-AR.md`](k8s-aws/README-K8S-AR.md).

ملخص الإعداد:

- Namespace: `star-cinema`
- Frontend NodePort: `30080` → Pod port `80`
- Backend Service: `backend` ClusterIP port `3000`
- RDS endpoint: `production-mysql-db.c4luug0kwdb4.us-east-1.rds.amazonaws.com:3306`
- Database: `star_cinema`
- VPC CIDR المستخدم في NetworkPolicy: `10.0.0.0/16`
- ECR account/region: `917536732384` / `us-east-1`
- Release image tag: `15`

النسخة لا تنشئ Database Deployment داخل Kubernetes؛ تستخدم RDS الحالية. كما أنها لا تتضمن كلمات مرور أو JWT secrets. يجب أن تكون الـSecrets التالية موجودة مسبقًا في Namespace `star-cinema`:

- `star-cinema-db-credentials` بالمفتاحين `username` و`password`.
- `star-cinema-app-secrets` بالمفتاح `jwt-secret`.

لا تستبدل Secrets الموجودة التي تم اختبارها مع RDS بقيم جديدة غير متوافقة معها.

## البيانات والحجوزات

`database/seed.sql` يضيف أفلامًا ومواعيد عرض تجريبية فقط. لا ينشئ حجوزات تلقائيًا، حتى لا تختلط بيانات تجريبية بحجوزات العملاء على RDS. ينشئ المستخدم الحجز من واجهة الموقع، وبعد نجاح العملية يظهر في `My bookings`. ويستطيع Admin رؤية جميع الحجوزات من `/admin`.

## تشغيل الاختبارات

بعد نشر التطبيق وتشغيل port-forward أو الوصول إلى NodePort، شغّل:

```bash
node tests/k8s-smoke.mjs http://127.0.0.1:8080
```

الاختبار يتحقق من مسارات SPA وصفحة الحجز والـHealth API والتسجيل والدخول والحجز الجماعي وتعارض المقاعد والإلغاء وصلاحيات Admin. لاختبار وظائف Admin بالكامل عرّف `STAR_ADMIN_EMAIL` و`STAR_ADMIN_PASSWORD` لحساب Admin تجريبي موجود بالفعل.

راجع [`docs/CHANGELOG-v15-AR.md`](docs/CHANGELOG-v15-AR.md) للتعديلات الجديدة.
