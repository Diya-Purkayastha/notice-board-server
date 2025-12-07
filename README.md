
---

# ⭐ README — Server Side (notice-board-server)

```md
# 📰 Notice Board Management System — Server Side  
Backend API for Notice Board System with user roles, notice approval workflow, comments, and admin controls.  
Built with **Node.js**, **Express**, and **MongoDB**.

---

## 🚀 Live Server  
👉 https://notice-board-site.netlify.app/

---

## ✨ Features (Server)

### 👤 User Management  
- Users table with role field: **admin / teacher / student**  
- Register & login endpoints  
- Password hashing for security  
- Role-based authorization middleware  

### 📰 Notice Management  
- Teacher can **create** notices  
- Admin can:  
  - **Approve / Reject Notices**  
  - **Edit Notices**  
  - **Delete Notices**  
- Notice status stored in a separate **NOTICE_APPROVAL** collection  
- Notices categorized by type: General, Important, Urgent  

### 💬 Comments API  
- Any logged-in user can comment  
- Each comment linked with user + notice  
- Fetch, display, and moderate comments  

### 🔒 Security  
- JWT-based authentication  
- Middleware to protect routes  
- Strict access control for admin/teacher-only operations  

### 📦 Collections  
- `USER`  
- `NOTICE`  
- `COMMENT`  
- `NOTICE_APPROVAL`  
(Follows your ER diagram structure)

---

## 🛠️ Tech Stack  
- **Node.js**  
- **Express.js**  
- **MongoDB (Native Driver)**  
- **JWT Authentication**  
- **bcrypt**  
- **dotenv + CORS**  

---

