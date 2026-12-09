# إزاي تقرأ الـDockerfiles الثلاثة؟

خد طلب بسيط زي حجز `A1`. المتصفح بيشغّل JavaScript متبني من React، وبيبعت `POST /api/bookings`. Nginx بياخد المسار ده ويوصّله لسيرفر Node. السيرفر بيتأكد من الـJWT وبعدين بيفتح معاملة في MySQL. عند التأكيد، القيد الفريد في الداتابيز بيحجز المقعد للعرض ده. لما المستخدم يلغيه، سجل الحجز بيفضل موجود وحالته بتتغير، والكرسي يبقى متاح للحجز من جديد.

## صورة الواجهة

| جزء الـDockerfile | وظيفته في المشروع |
|---|---|
| `FROM node:22-bookworm-slim AS build` | بيجهّز Node وnpm للمرحلة اللي هتبني React. |
| `WORKDIR /app` ثم `COPY package.json package-lock.json` | بيحدد مكان الشغل وبينسخ تعريف الاعتمادات الأول. تغيير صفحة حجز لوحدها بيسمح بإعادة استخدام طبقة الحزم. |
| `RUN npm ci` | بينزّل إصدارات الحزم المحددة في الـlockfile، ومنها Vite. |
| `COPY ...` ثم `RUN npm run build` | بينسخ صفحات React والـCSS وبيحوّلها لـHTML وملفات JavaScript وCSS في `dist`. |
| `FROM ubuntu:24.04` ثم `RUN apt-get ...` | بداية صورة التشغيل اللي هتدخل الـPod. التثبيت بيجهّز Nginx وcurl وبيشيل الموقع الافتراضي علشان يبقى فيه إعداد واحد لخدمتنا. |
| `COPY nginx.conf` و`COPY --from=build` | بيحط إعداد الـproxy وملفات `dist` في مكان Nginx. مسارات زي `/bookings` بتفتح React حتى لو عملت Refresh. |
| `EXPOSE 80` و`HEALTHCHECK` | المنفذ المتوقع وفحص HTTP عند استخدام محرك بيدعم Docker health checks. Kubernetes بيستخدم الـprobes المكتوبة في الـDeployment. |
| `CMD ["nginx", "-g", "daemon off;"]` | وقت التشغيل بيخلي Nginx العملية الرئيسية اللي بتفضل شغالة طول حياة الكونتينر. |

## صورة الـBackend

| جزء الـDockerfile | وظيفته في المشروع |
|---|---|
| `FROM node:22-bookworm-slim AS dependencies` و`npm ci --omit=dev` | بيجهّز حزم التشغيل بتاعة Express وmysql2 وJWT وباقي الاعتمادات باستخدام الـlockfile المرفق. |
| `FROM ubuntu:24.04` و`RUN apt-get ...` | بيجهّز نظام التشغيل ومكتبة C++ وشهادات الاتصال. بيعمل كمان مستخدم خدمة اسمه `cinema`. |
| `COPY --from=dependencies` | بينقل برنامج `node` وحزم التطبيق للصورة النهائية. |
| `ENV NODE_ENV=production` و`WORKDIR /app` | بيضبط وضع التشغيل ومسار الكود. إعدادات الاتصال وكلمة المرور بتدخل وقت إنشاء الـPod. |
| `COPY src/` و`COPY scripts/` | مسارات الـAPI وسكريبت إنشاء مدير السينما. |
| `USER 10001:10001` | تشغيل Node بهوية مستخدم الخدمة `cinema` الرقمية. |
| `EXPOSE 3000` و`HEALTHCHECK` | الـAPI بيتأكد من الاتصال بالداتابيز في `/api/health`. |
| `CMD ["node", "src/server.js"]` | ده اللي بيبدأ Express لما الـPod يشتغل. |

## صورة قاعدة البيانات

| جزء الـDockerfile | وظيفته في المشروع |
|---|---|
| `FROM mysql:8.4 AS upstream` | مصدر سكريبت التهيئة الرسمي اللي بيفهم `MYSQL_USER` و`MYSQL_PASSWORD` وملفات التأسيس. |
| `FROM ubuntu:24.04 AS binaries` | بينزّل MySQL Community 8.4.13 من Oracle حسب معمارية الجهاز وبيطابق المحتوى مع `SHA256SUMS`. ملفا amd64 وarm64 مختلفين. |
| `tar -xJf` ثم `COPY --from=binaries` | بيفك حزمة MySQL وينقل الملفات الجاهزة للصورة النهائية. |
| `FROM ubuntu:24.04` و`ENV PATH=...` | الـPod بيشغّل MySQL فوق Ubuntu، وبيلاقي أوامر `mysql` و`mysqld` في `/opt/mysql/bin`. |
| `RUN apt-get ...` وحساب `mysql` | بيثبّت مكتبات التشغيل و`gosu`، ويجهّز امتداد مكتبة `libaio` اللي محتاجاه حزمة MySQL. بيحدد ملكية مجلدات البيانات والـsocket. |
| `COPY my.cnf` | بيحدد منفذ الخدمة الافتراضي، مجلد `/var/lib/mysql` وتوقيت UTC. |
| `COPY schema.sql` و`COPY seed.sql` | في أول تشغيل على مجلد بيانات فاضي، التهيئة تعمل الجداول ثم تدخل الأفلام والمواعيد. الـPVC الموجود بيحتفظ ببياناته عند إعادة التشغيل. |
| `ENTRYPOINT` و`CMD` | سكريبت التهيئة يبدأ الأول، ثم يسلم التشغيل لـ`mysqld`. الجداول والحسابات تتعمل وقت التشغيل بعد ما Kubernetes يمرر الـSecrets. |

ملفات `.dockerignore` بتخلي `node_modules` المحلي ناتج تثبيت على جهازك خارج سياق البناء. `EXPOSE` بيوثّق المنفذ داخل الصورة، والـService بتاع Kubernetes هو اللي بيوصّل الترافيك للـPod.

للمراجعة من المصدر الرسمي: [Multi-stage Docker builds](https://docs.docker.com/build/building/multi-stage/) · [MySQL generic Linux binaries](https://dev.mysql.com/doc/refman/8.4/en/binary-installation.html) · [MySQL container initialization](https://hub.docker.com/_/mysql).
