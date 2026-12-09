
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    environment {
        // AWS Configuration
        AWS_REGION = 'us-east-1'
        AWS_ACCOUNT_ID = '917536732384'

        // ECR Configuration
        ECR_REGISTRY = '917536732384.dkr.ecr.us-east-1.amazonaws.com'
        FRONTEND_REPO = 'star-cinema-frontend'
        BACKEND_REPO = 'star-cinema-backend'

        // Kubernetes Configuration
        K8S_NAMESPACE = 'star-cinema'
    }

    stages {

        // 1. Checkout source code from GitHub
        stage('Checkout') {
            steps {
                checkout scm

                script {
                    env.IMAGE_TAG = "${BUILD_NUMBER}-${sh(
                        script: 'git rev-parse --short=7 HEAD',
                        returnStdout: true
                    ).trim()}"
                }
            }
        }

        // 2. Install Dependencies
        stage('Install Dependencies') {
            parallel {
                stage('Frontend Dependencies') {
                    steps {
                        dir('frontend') {
                            sh 'npm ci'
                        }
                    }
                }

                stage('Backend Dependencies') {
                    steps {
                        dir('backend') {
                            sh 'npm ci'
                        }
                    }
                }
            }
        }

        // 3. Test Application
        stage('Test') {
            parallel {
                stage('Frontend Test') {
                    steps {
                        dir('frontend') {
                            sh '''
                                npm run test --if-present
                            '''
                        }
                    }
                }

                stage('Backend Test') {
                    steps {
                        dir('backend') {
                            sh '''
                                npm run test --if-present

                                find src scripts \
                                -type f -name '*.js' \
                                -print0 | xargs -0 -r -n1 node --check
                            '''
                        }
                    }
                }
            }
        }

        // 4. Build Frontend Application
        stage('Frontend Build') {
            steps {
                dir('frontend') {
                    sh 'npm run build'
                }
            }
        }

        // 5. Build Docker Images
        stage('Docker Build') {
            steps {
                sh '''
                    docker build \
                    -t $FRONTEND_REPO:$IMAGE_TAG \
                    ./frontend

                    docker build \
                    -t $BACKEND_REPO:$IMAGE_TAG \
                    ./backend
                '''
            }
        }

        // 6. Ensure ECR Repositories Exist
        stage('Prepare ECR') {
            steps {
                sh '''
                    aws ecr describe-repositories \
                    --repository-names $FRONTEND_REPO \
                    --region $AWS_REGION >/dev/null 2>&1 || \
                    aws ecr create-repository \
                    --repository-name $FRONTEND_REPO \
                    --region $AWS_REGION

                    aws ecr describe-repositories \
                    --repository-names $BACKEND_REPO \
                    --region $AWS_REGION >/dev/null 2>&1 || \
                    aws ecr create-repository \
                    --repository-name $BACKEND_REPO \
                    --region $AWS_REGION
                '''
            }
        }

        // 7. Login to AWS ECR
        stage('Login to ECR') {
            steps {
                sh '''
                    aws ecr get-login-password \
                    --region $AWS_REGION |
                    docker login \
                    --username AWS \
                    --password-stdin $ECR_REGISTRY
                '''
            }
        }

        // 8. Push Images to ECR
        stage('Push to ECR') {
            steps {
                sh '''
                    docker tag \
                    $FRONTEND_REPO:$IMAGE_TAG \
                    $ECR_REGISTRY/$FRONTEND_REPO:$IMAGE_TAG

                    docker tag \
                    $BACKEND_REPO:$IMAGE_TAG \
                    $ECR_REGISTRY/$BACKEND_REPO:$IMAGE_TAG

                    docker push \
                    $ECR_REGISTRY/$FRONTEND_REPO:$IMAGE_TAG

                    docker push \
                    $ECR_REGISTRY/$BACKEND_REPO:$IMAGE_TAG
                '''
            }
        }

        // 9. Deploy to K3s
        stage('Deploy to K3s') {
            steps {
                withCredentials([
                    file(
                        credentialsId: 'k3s-kubeconfig',
                        variable: 'KUBECONFIG_FILE'
                    )
                ]) {
                    sh '''
                        set -e

                        export KUBECONFIG="$KUBECONFIG_FILE"

                        # Verify Kubernetes connection
                        kubectl get nodes

                        # Ensure namespace exists
                        kubectl apply -f k8s/namespace.yaml

                        # Verify RDS credentials Secret exists
                        kubectl get secret star-cinema-db-credentials \
                        -n $K8S_NAMESPACE

                        # Create JWT Secret if it does not exist
                        if ! kubectl get secret star-cinema-app-secrets \
                        -n $K8S_NAMESPACE >/dev/null 2>&1; then

                            JWT_SECRET=$(openssl rand -hex 32)

                            kubectl create secret generic \
                            star-cinema-app-secrets \
                            --from-literal=jwt-secret="$JWT_SECRET" \
                            -n $K8S_NAMESPACE

                            unset JWT_SECRET
                        fi

                        # Refresh ECR image pull credentials
                        ECR_PASSWORD=$(aws ecr get-login-password \
                        --region $AWS_REGION)

                        kubectl create secret docker-registry \
                        ecr-registry-credentials \
                        --docker-server=$ECR_REGISTRY \
                        --docker-username=AWS \
                        --docker-password="$ECR_PASSWORD" \
                        -n $K8S_NAMESPACE \
                        --dry-run=client -o yaml | kubectl apply -f -

                        unset ECR_PASSWORD

                        # Attach imagePullSecret to default ServiceAccount
                        kubectl patch serviceaccount default \
                        -n $K8S_NAMESPACE \
                        --type=merge \
                        -p '{"imagePullSecrets":[{"name":"ecr-registry-credentials"}]}'

                        # Prepare temporary Kustomize directory
                        DEPLOY_DIR=$(mktemp -d)
                        trap 'rm -rf "$DEPLOY_DIR"' EXIT

                        cp -R k8s "$DEPLOY_DIR/k8s"

                        # Override image names and tags
                        cat >> "$DEPLOY_DIR/k8s/kustomization.yaml" <<EOF
images:
  - name: star-cinema-frontend
    newName: $ECR_REGISTRY/$FRONTEND_REPO
    newTag: "$IMAGE_TAG"
  - name: star-cinema-backend
    newName: $ECR_REGISTRY/$BACKEND_REPO
    newTag: "$IMAGE_TAG"
EOF

                        # Apply Kubernetes manifests
                        kubectl apply -k "$DEPLOY_DIR/k8s"

                        # Wait for application rollout
                        kubectl rollout status \
                        deployment/frontend-deployment \
                        -n $K8S_NAMESPACE --timeout=10m

                        kubectl rollout status \
                        deployment/backend-deployment \
                        -n $K8S_NAMESPACE --timeout=10m

                        # Verify deployment
                        kubectl get pods,svc,hpa \
                        -n $K8S_NAMESPACE
                    '''
                }
            }
        }
    }

    post {
        success {
            echo 'STAR Cinema Pipeline completed successfully!'
            echo "Deployed image tag: ${IMAGE_TAG}"
        }

        failure {
            echo 'STAR Cinema Pipeline failed. Check Console Output.'
        }

        always {
            sh 'docker logout "$ECR_REGISTRY" || true'
            echo 'Pipeline execution finished.'
        }
    }
}
