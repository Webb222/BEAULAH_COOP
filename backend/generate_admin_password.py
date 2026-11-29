"""Generate bcrypt hash for admin password"""
import bcrypt

password = "admin123"
hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

print(f"Password: {password}")
print(f"Bcrypt hash: {hashed}")
print(f"\nSQL to update admin user:")
print(f"UPDATE users SET hashed_pw = '{hashed}' WHERE email = 'admin@admin.com';")
