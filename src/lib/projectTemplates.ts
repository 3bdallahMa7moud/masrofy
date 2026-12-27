export const PACKAGE_JSON = `{
  "name": "masrofy",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "i18next": "^25.3.2",
    "i18next-browser-languagedetector": "^8.2.0",
    "react": "^19.1.2",
    "react-dom": "^19.1.2",
    "react-i18next": "^15.6.0",
    "react-router-dom": "^7.6.3",
    "recharts": "3.2.0"
  },
  "devDependencies": {
    "@types/react": "^19.1.8",
    "@types/react-dom": "^19.1.6",
    "@vitejs/plugin-react": "^6.0.1",
    "autoprefixer": "^10.4.21",
    "jiti": "^2.6.1",
    "postcss": "^8.5.6",
    "tailwindcss": "^3.4.17",
    "typescript": "~5.8.3",
    "unplugin-auto-import": "^19.3.0",
    "vite": "^8.0.1"
  }
}
`;

export const INDEX_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#0f3d33" />
    <title>مصروفاتي | إدارة الأموال والمصروفات الشخصية</title>
    <meta
      name="description"
      content="مصروفاتي تطبيق شخصي لإدارة الأموال والمصروفات والدخل والميزانية الشهرية والديون وأهداف الادخار بالجنيه المصري."
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Pacifico&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/remixicon/4.5.0/remixicon.min.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

export const README = `# مصروفاتي - تطبيق إدارة الأموال والمصروفات

تطبيق شخصي لإدارة الأموال والمصروفات والدخل والميزانية الشهرية والديون وأهداف الادخار.
يعمل بالكامل في المتصفح، ويحفظ بياناتك على جهازك فقط (LocalStorage)، بدون خادم أو حساب.

## المتطلبات

- Node.js إصدار 20 أو أحدث (يُنزَّل من nodejs.org)
- أي متصفح حديث (Chrome / Edge / Firefox / Safari)

## خطوات التشغيل

1. فك ضغط ملف الـ ZIP في أي مجلد على جهازك.
2. افتح الطرفية (Terminal أو CMD) داخل مجلد المشروع.
3. ثبّت المكتبات:

   npm install

4. شغّل المشروع:

   npm run dev

5. افتح الرابط الذي يظهر في الطرفية (عادة http://localhost:3000).

## بناء نسخة نهائية للنشر

npm run build

ثم ارفع محتويات مجلد out على أي استضافة ملفات ثابتة (Netlify / Vercel / GitHub Pages / أي سيرفر).

## بنية المشروع

- index.html : صفحة الدخول
- src/main.tsx : نقطة البداية
- src/App.tsx : التطبيق والراوتر
- src/pages : صفحات التطبيق
- src/components : المكوّنات المشتركة
- src/context : حالة التطبيق وإدارة البيانات
- src/lib : التخزين والحسابات والتنسيق
- src/data : التصنيفات والحسابات الافتراضية
- vite.config.ts / tailwind.config.ts / tsconfig.json : إعدادات البناء

## ملاحظات

- البيانات محفوظة في متصفح الجهاز نفسه. مسح بيانات المتصفح يمسح بيانات التطبيق، لذا استخدم زر "تنزيل نسخة JSON" داخل صفحة الإعدادات بانتظام.
- لا يوجد تسجيل دخول ولا يُرسَل أي شيء إلى الإنترنت.
- العملة الأساسية هي الجنيه المصري (EGP).
`;

export const GITIGNORE = `node_modules
out
dist
.vite
*.local
.DS_Store
auto-imports.d.ts
`;