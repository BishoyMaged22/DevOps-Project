
output "vpc_id" {
  description = "Production VPC ID"
  value       = aws_vpc.production_vpc.id
}

output "public_subnet_id" {
  description = "Production Public Subnet ID"
  value       = aws_subnet.public_subnet.id
}

output "master_public_ip" {
  description = "Kubernetes Master Public IP"
  value       = aws_instance.k8s_master.public_ip
}

output "worker_public_ip" {
  description = "Kubernetes Worker Public IP"
  value       = aws_instance.k8s_worker.public_ip
}

output "jenkins_public_ip" {
  description = "Jenkins Server Public IP"
  value       = aws_instance.jenkins_server.public_ip
}

output "rds_endpoint" {
  description = "RDS MySQL Endpoint"
  value       = aws_db_instance.production_mysql.endpoint
}

output "rds_address" {
  description = "RDS MySQL Address"
  value       = aws_db_instance.production_mysql.address
}

output "rds_port" {
  description = "RDS MySQL Port"
  value       = aws_db_instance.production_mysql.port
}
