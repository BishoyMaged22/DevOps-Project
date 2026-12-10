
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

        // 1. Get source code from GitHub
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        // 2. Build Frontend
        stage('Frontend Build') {
            steps {
                dir('STAR CINEMA/STAR-Cinema/frontend') {
                    sh 'npm install'
                    sh 'npm run build'
                }
            }
        }

        // 3. Build and Test Backend
        stage('Backend Build & Test') {
            steps {
                dir('STAR CINEMA/STAR-Cinema/backend') {
                    sh 'npm install'
                    sh 'npm test'
                }
            }
        }

        // 4. Build Docker Images
        stage('Docker Build') {
            steps {
                sh '''
                    docker build \
                    -t $FRONTEND_REPO:$BUILD_NUMBER \
                    "STAR CINEMA/STAR-Cinema/frontend"

                    docker build \
                    -t $BACKEND_REPO:$BUILD_NUMBER \
                    "STAR CINEMA/STAR-Cinema/backend"
                '''
            }
        }

        // 5. Login to AWS ECR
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

        // 6. Tag and Push Images to ECR
        stage('Push to ECR') {
            steps {
                sh '''
                    docker tag \
                    $FRONTEND_REPO:$BUILD_NUMBER \
                    $ECR_REGISTRY/$FRONTEND_REPO:$BUILD_NUMBER

                    docker tag \
                    $BACKEND_REPO:$BUILD_NUMBER \
                    $ECR_REGISTRY/$BACKEND_REPO:$BUILD_NUMBER

                    docker push \
                    $ECR_REGISTRY/$FRONTEND_REPO:$BUILD_NUMBER

                    docker push \
                    $ECR_REGISTRY/$BACKEND_REPO:$BUILD_NUMBER
                '''
            }
        }

        /*
        // 7. Deploy to K3s
        stage('Deploy to K3s') {
            steps {
                withCredentials([
                    file(
                        credentialsId: 'k3s-kubeconfig',
                        variable: 'KUBECONFIG'
                    )
                ]) {
                    sh '''
                        export KUBECONFIG="$KUBECONFIG"

                        kubectl set image \
                        deployment/frontend-deployment \
                        frontend=$ECR_REGISTRY/$FRONTEND_REPO:$BUILD_NUMBER \
                        -n $K8S_NAMESPACE

                        kubectl set image \
                        deployment/backend-deployment \
                        backend=$ECR_REGISTRY/$BACKEND_REPO:$BUILD_NUMBER \
                        -n $K8S_NAMESPACE

                        kubectl rollout status \
                        deployment/frontend-deployment \
                        -n $K8S_NAMESPACE

                        kubectl rollout status \
                        deployment/backend-deployment \
                        -n $K8S_NAMESPACE
                    '''
                }
            }
        }
        */

    }

    post {
        success {
            echo 'Star Cinema Pipeline completed successfully!'
        }

        failure {
            echo 'Star Cinema Pipeline failed. Check Console Output.'
        }

        always {
            echo 'Pipeline execution finished.'
        }
    }
}
