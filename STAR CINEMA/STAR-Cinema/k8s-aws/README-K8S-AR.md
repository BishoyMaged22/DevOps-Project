# نشر STAR Cinema على AWS ECR وK3s وRDS

هذه الملفات مخصصة للكلاستر الحالي الذي يستخدم:

- Namespace: `star-cinema`
- K3s Master: `10.0.1.133` وWorker: `10.0.1.114`
- Frontend: NodePort `30080` ثم Pod على `80`
- Backend: ClusterIP باسم `backend` على `3000`
- MySQL: Amazon RDS خارج Kubernetes على `3306`
- VPC CIDR: `10.0.0.0/16`
- ECR repositories: `star-cinema-frontend` و`star-cinema-backend`

**مهم:** لا يوجد Deployment لقاعدة البيانات هنا. لا تنشر MySQL داخل K3s، لأن قاعدة البيانات الحالية هي RDS. كذلك لا تطبق ملفات Minikube المحلية على كلاستر AWS.

## 1. المتطلبات قبل النشر

تأكد من وجود الـSecrets التالية داخل `star-cinema`، وأنها تحتوي على المفاتيح الصحيحة:

- `star-cinema-db-credentials`: `username` و`password`
- `star-cinema-app-secrets`: `jwt-secret`

الملفات لا تحتوي على كلمات مرور أو مفاتيح فعلية. احتفظ بالـSecrets الحالية التي تم اختبارها، ولا تنشئ Secrets جديدة بقيم مختلفة عن بيانات RDS الحالية.

تأكد أيضًا من أن Worker role لديه صلاحية ECR pull، وأن Security Group الخاصة بـRDS تسمح بـTCP/3306 من Security Group الخاصة بالـWorker. افتح TCP/30080 في Security Group الخاصة بالـWorker من عناوين العملاء المسموح لها فقط، حتى يصل المستخدمون إلى Frontend NodePort.

## 2. بناء ودفع الإصدار 15 إلى ECR

نفّذ من مجلد المشروع على جهاز/سيرفر عليه Docker وAWS CLI، مع صلاحية ECR push:

```bash
export AWS_REGION=us-east-1
export AWS_ACCOUNT_ID=917536732384
export IMAGE_TAG=15

aws ecr get-login-password --region "$AWS_REGION" | docker login \
  --username AWS --password-stdin "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"

docker build -t star-cinema-frontend:$IMAGE_TAG ./frontend
docker build -t star-cinema-backend:$IMAGE_TAG ./backend

docker tag star-cinema-frontend:$IMAGE_TAG \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/star-cinema-frontend:$IMAGE_TAG"
docker tag star-cinema-backend:$IMAGE_TAG \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/star-cinema-backend:$IMAGE_TAG"

docker push "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/star-cinema-frontend:$IMAGE_TAG"
docker push "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/star-cinema-backend:$IMAGE_TAG"
```

استخدمنا tag `15` لأن الإصدار السابق المذكور في إعدادات النشر كان `14`. لا تعِد استخدام tag قديم لصورة مختلفة.

## 3. تطبيق الإصدار على K3s

نفّذ من Master أو جهاز متصل بنفس Kubernetes context:

```bash
sudo k3s kubectl apply -k k8s-aws/
sudo k3s kubectl rollout status deployment/backend-deployment -n star-cinema --timeout=5m
sudo k3s kubectl rollout status deployment/frontend-deployment -n star-cinema --timeout=5m
sudo k3s kubectl get pods,svc,hpa,networkpolicy -n star-cinema -o wide
```

لو الـNamespace والـSecrets موجودين بالفعل، سيحتفظ التطبيق بالـSecrets الموجودة. ملف الـConfigMap يضبط RDS endpoint واسم قاعدة البيانات والمنفذ فقط.

## 4. تحقق من الواجهة والـAPI

```bash
sudo k3s kubectl get endpoints -n star-cinema backend frontend
sudo k3s kubectl exec -n star-cinema deployment/frontend-deployment -- \
  curl -fsS http://backend:3000/api/health
```

المفروض يرجع Health response يحتوي على `"database":"connected"`.

افتح الموقع من خلال:

```text
http://<WORKER-PUBLIC-IP>:30080
```

اختبر مباشرة:

- `/booking?movieId=1`
- `/bookings` بعد تسجيل الدخول
- `/admin` بحساب Admin

صفحة `/booking` و`/bookings` هي SPA routes، لذلك Nginx لازم يرجع `index.html` للمسارات دي. الـNginx config المرفق يحقق ذلك، ويحوّل `/api/` إلى Service اسمها `backend`.

## 5. فحص الحجوزات في قاعدة البيانات

للتأكد هل هناك حجوزات فعلية في RDS:

```sql
SELECT COUNT(*) AS total_bookings FROM bookings;

SELECT b.id, u.name, u.email, m.title, s.starts_at,
       b.seat_code, b.status, b.created_at
FROM bookings b
JOIN users u ON u.id = b.user_id
JOIN showtimes s ON s.id = b.showtime_id
JOIN movies m ON m.id = s.movie_id
ORDER BY b.created_at DESC;
```

`seed.sql` لا ينشئ حجوزات تجريبية عمدًا. لا نضيف بيانات حجز وهمية تلقائيًا إلى قاعدة بيانات RDS حتى لا تختلط بالبيانات الحقيقية.

## 6. ملاحظات

- `frontend` Service يجب أن يظل NodePort `30080` وفق إعدادات الـWorker الحالية.
- اسم Backend Service يجب أن يكون `backend` لأن Nginx يستخدم `http://backend:3000`.
- Backend NetworkPolicy يسمح بالاتصال بـRDS على `10.0.0.0/16:3306`. لو تغير VPC CIDR يجب تعديل السياسة.
- HPA يحتاج Metrics Server شغالًا، ويحتاج CPU requests محددة، وهي موجودة في Deployments.
- لا تضع أي password أو JWT secret داخل ConfigMap أو Git.
