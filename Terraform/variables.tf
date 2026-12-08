variable "my_ip" {
  description = "Your public IP address"
  type        = string
}

variable "ubuntu_ami_id" {
  description = "Ubuntu 24.04 LTS AMI ID"
  type        = string
  default     = "ami-09b36b21bdba133c7"
}

variable "db_password" {
  description = "RDS master password"
  type        = string
  sensitive   = true
}
