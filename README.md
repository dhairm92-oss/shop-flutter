# 👗 Fashion Store — Full-Stack E-Commerce Platform

![Flutter](https://img.shields.io/badge/Flutter-Mobile-02569B?logo=flutter)
![React](https://img.shields.io/badge/React-Admin-61DAFB?logo=react)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma)
![License](https://img.shields.io/badge/status-portfolio-informational)

A complete, production-style clothing store platform built end to end as a
**monorepo**: a mobile shopping app, an admin dashboard, and the backend API
that powers both. Built to practice and demonstrate a real, full-stack
e-commerce architecture rather than a single isolated app.

---

## 🧱 Project Structure

This is a monorepo with three coordinated apps:

```
shop-flutter/
├── apps/
│   ├── mobile/     # Flutter app (customer-facing)
│   ├── admin/      # React admin dashboard
│   └── backend/    # Express + Prisma API
├── deploy/         # Docker/Render deployment config
└── render.yaml     # Render.com deployment blueprint
```

---

## ✨ Features

### 📱 Mobile App (Flutter)
- Full shopping flow: browse catalog, cart, favorites, checkout, order history
- Arabic & English support with full **RTL/LTR** switching
- Light & dark theme modes
- State management with **Riverpod**
- Clean architecture (core, auth, catalog, commerce, reviews/notifications, onboarding modules)

### 🖥️ Admin Dashboard (React)
- Product & category management (create, update, delete)
- Order management and status tracking
- Light/dark themes with Tailwind CSS
- Secure admin authentication & session handling
- Onboarding content management

### ⚙️ Backend API (Node.js + Express + Prisma)
- REST API with Prisma ORM (SQLite for development, PostgreSQL-ready for production)
- JWT-based authentication with role-based access (Customer / Admin)
- Products, categories, cart, favorites, orders, addresses, reviews, notifications
- Environment-based secure admin bootstrap
- Dockerized for deployment (Render.com blueprint included)

---

## 🛠️ Built With

| Layer | Stack |
|---|---|
| Mobile | Flutter, Dart, Riverpod |
| Admin Panel | React, Tailwind CSS |
| Backend | Node.js, Express, Prisma |
| Database | SQLite (dev) → PostgreSQL (production) |
| Auth | JWT |
| Deployment | Docker, Render.com |

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- Flutter SDK 3.0+
- npm

### 1. Clone the repo
```bash
git clone https://github.com/dhairm92-oss/shop-flutter.git
cd shop-flutter
```

### 2. Backend
```bash
cd apps/backend
npm install
npm run dev
```

### 3. Admin Dashboard
```bash
cd apps/admin
npm install
npm run dev
```

### 4. Mobile App
```bash
cd apps/mobile
flutter pub get
flutter run
```

> Or use the included `start-all.cmd` on Windows to launch backend + admin together.

---

## ☁️ Deployment

The backend ships with a ready-to-use `render.yaml` blueprint and a
Dockerfile under `deploy/`, so the API can be deployed directly to
[Render](https://render.com) with persistent disk storage and a health
check endpoint.

---

## 📸 Screenshots

Screenshots coming soon.

---

## 👨‍💻 Developer

**Mohammed Dhair** — Flutter & Full-Stack Developer
[Upwork](https://www.upwork.com/freelancers/mohammeddhair) · [GitHub](https://github.com/dhairm92-oss)

---

## 📄 License

Built as a personal portfolio project. Available for reference; not licensed for production reuse without permission.
