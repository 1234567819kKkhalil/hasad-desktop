# حصاد (Hasad): ملف تسليم المشروع

> آخر تحديث: 13 ديسمبر 2026 · آخر commit: `Batch 2: employee codes, Excel/PDF export permissions…` على فرع `main`
> المستودع: `https://github.com/1234567819kKkhalil/hasad-desktop` · المجلد على جهاز المالك: `D:\projects\hasad`

هذا الملف يشرح المشروع كاملاً وأين وصل، عشان أي شخص أو حساب ثاني يكمل الشغل من غير ما يسأل.

---

## 1. الهدف والنطاق

**حصاد** نظام لإدارة ملفات أسر الشهداء (والأسرى والمفقودين): بيانات الشهيد، الزوجات/الأرامل، الأبناء/الأيتام، الأوراق الثبوتية، الاستفادات (المساعدات)، جدول الزيارات، الإحصائيات، التنبيهات، الموظفين والصلاحيات، سجل التدقيق، والنسخ الاحتياطي.

**القرار الحالي (مهم):**
- **نسخة الدسكتوب فقط (ويندوز)، وتعمل بدون إنترنت نهائياً.** كل شيء على جهاز واحد: البرنامج + قاعدة البيانات + الملفات.
- **النسخة الأونلاين (Vercel + Neon) ملغية**، وكودها انشال من المشروع بالكامل (14/12/2026).
- **مستخدم واحد/جهاز واحد.** ما في مزامنة بين الأجهزة. نقل البيانات بين الأجهزة يتم بالنسخة الاحتياطية (ملف `.hsd`) واسترجاعها.
- الواجهة عربية (RTL) أساساً + إنجليزية.

**المالك:** المهندس خليل. يفضّل الردود بالعربي (لهجة فلسطينية)، والسرعة، وأن يتم الشغل كاملاً بدون أسئلة كثيرة.

**قواعد مهمة من المالك:**
- **لا شيء على قرص C.** كل الشغل والكاش والملفات المؤقتة على D (`npm_config_cache=D:\.npm-cache`، `TEMP/TMP=D:\.tmp`، `ELECTRON_CACHE=D:\.electron-cache`، `ELECTRON_BUILDER_CACHE=D:\.electron-builder-cache`).
- كل التعديلات تنحفظ بمجلد المشروع `D:\projects\hasad` وتُعمل لها commit (وترفع على GitHub `main`).
- بعد أي تعديل: بناء ملف تثبيت جديد وتسليمه.

---

## 2. التقنيات

| الجزء | التقنية |
|---|---|
| غلاف الدسكتوب | Electron 45 (`desktop/main.js`)، ملف التثبيت بـ electron-builder 26 (NSIS) |
| قاعدة البيانات | PostgreSQL 18 مدمجة عبر `embedded-postgres` (تشتغل مع البرنامج وتطفى معه) |
| السيرفر | NestJS 12 + TypeScript (ESM) بنمط Service-Repository، Prisma 7 + `@prisma/adapter-pg` |
| المصادقة | JWT، كلمات السر `bcryptjs` |
| التصدير | Excel: ExcelJS (`.xlsx`) · Word: مكتبة `docx` (`.docx` حقيقي مع RTL) · PDF: puppeteer-core + Microsoft Edge الموجود على الجهاز |
| النسخ الاحتياطي | JSON مضغوط gzip ومشفّر AES-256-GCM (ملف `.hsd`) |
| الواجهة | React 19 + TypeScript + Vite 8، Ant Design 6 (RTL)، TanStack Query، i18next، Recharts، dayjs |
| الخط | IBM Plex Sans Arabic (مضمّن، ما يحتاج نت) |

---

## 3. بنية المجلدات

```
D:\projects\hasad\
├── backend\                 السيرفر (NestJS)
│   ├── prisma\schema.prisma         مخطط قاعدة البيانات (كل الجداول والـ enums)
│   ├── prisma\migrations\           ترحيلات SQL (تنطبق تلقائياً بالدسكتوب)
│   ├── src\app.factory.ts           إعداد التطبيق (مشترك)
│   ├── src\desktop.ts               نقطة تشغيل السيرفر داخل الدسكتوب
│   ├── src\common\                  auth (guard/permissions/decorators)، prisma، repository أساسي، i18n، request-context، utils
│   └── src\modules\                 martyrs, orphans, widows, benefits, visits, lookups, stats, alerts, users, auth, audit, backups, export
├── frontend\                # الواجهة (React)
│   └── src\
│       ├── app\                     router, Providers, theme, i18n (ar.ts / en.ts), desktop-mode.ts
│       ├── core\                    api client, auth, layout, components, types.ts, utils
│       └── features\                dashboard, martyrs, orphans, widows, benefits, visits, lookups, alerts, users, audit, archive, backups, profile, auth
├── desktop\                 # تطبيق Electron
│   ├── main.js                      تشغيل Postgres + الترحيلات + السيرفر + النافذة
│   ├── scripts\prepare.mjs          تجميع السيرفر (esbuild) + نسخ الواجهة والترحيلات إلى desktop\app
│   ├── scripts\make-icon.mjs        توليد الأيقونة
│   ├── build\icon.png
│   └── release\Hasad-Setup-1.0.0.exe    ← ملف التثبيت النهائي
└── HANDOFF.md               # هذا الملف
```

---

## 4. التشغيل والبناء

> كل الأوامر في PowerShell. قبلها:
> ```powershell
> $env:npm_config_cache='D:\.npm-cache'; $env:TEMP='D:\.tmp'; $env:TMP='D:\.tmp'
> $env:ELECTRON_CACHE='D:\.electron-cache'; $env:ELECTRON_BUILDER_CACHE='D:\.electron-builder-cache'
> $env:CSC_IDENTITY_AUTO_DISCOVERY='false'; $env:NODE_OPTIONS='--max-old-space-size=900'
> ```
> ملاحظة: الجهاز ذاكرته محدودة، فـ `NODE_OPTIONS` مهم وإلا البناء يقع.

### تطوير (اختياري)
- قاعدة تطوير محلية: PostgreSQL 16 مثبّت كخدمة على الجهاز (`postgresql-16`)، و`backend\.env` فيه `DATABASE_URL` و `JWT_SECRET` و `BACKUP_KEY` و `ADMIN_USERNAME/ADMIN_PASSWORD`.
- ترحيل جديد بعد تعديل `schema.prisma`: `npx prisma migrate dev --name xxx` (لو رفض لأنه غير تفاعلي: `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` واكتب الناتج يدوياً بمجلد ترحيل جديد، ثم `npx prisma migrate deploy` و `npx prisma generate`).

### بناء ملف التثبيت (الخطوات بالترتيب)
```powershell
cd D:\projects\hasad\backend;  npx prisma generate; npx nest build
cd D:\projects\hasad\frontend; npx vite build
cd D:\projects\hasad\desktop
$env:HASAD_SEED='D:\.tmp\no-seed.hsd'      # ملف غير موجود = نسخة فاضية بدون بيانات (هيك بنسلّم)
node scripts\prepare.mjs
npx electron-builder --win --dir           # يبني release\win-unpacked
npx electron-builder --win nsis --prepackaged release\win-unpacked   # يبني Hasad-Setup-1.0.0.exe
```
- إذا طلع `spawn UNKNOWN` من electron-builder: أعد نفس الأمر مرة ثانية (غالباً مضاد الفيروسات بيقفل الملف لحظة).
- الأيقونة: `node scripts\make-icon.mjs` (تستخدم Edge).

### الاختبارات (لازم تنجح قبل أي ملف تثبيت)
```powershell
cd D:\projects\hasad\backend;  npm test            # اختبارات الوحدات (سريعة، بدون قاعدة)
cd D:\projects\hasad\backend;  npm run test:e2e    # يبني السيرفر ويشغّل اختبارات التكامل
cd D:\projects\hasad\frontend; npm test            # الترجمات (عربي = إنجليزي، وكل مفتاح مستخدم موجود) + أدوات التنسيق
```
- اختبارات التكامل بتعمل قاعدة **منفصلة** اسمها `hasad_test` على نفس Postgres المحلي (بتنمسح وبتنعمل من جديد كل مرة بكل الترحيلات)، وما بتلمس قاعدة التطوير. لتغيير مكانها: `TEST_DATABASE_URL`.
- بتشغّل السيرفر المبني (`dist`) نفسه اللي بيدخل بملف التثبيت.
- الملفات: `backend/test/*.e2e-spec.ts` (الدخول، الموظفين والصلاحيات، ملفات الأسر والأوراق والتصدير، الاستفادات والزيارات والأرامل والأيتام والإحصائيات، النقل بالفلاشة، النسخ الاحتياطي والاسترجاع) و `backend/src/**/*.spec.ts` (الصلاحيات، البحث العربي، التواريخ، التشفير وتوافق الملفات القديمة).
- وقت كتابة هالملف: 26 وحدة + 48 تكامل + 7 واجهة، كلها ناجحة.

### تجربة النسخة المبنية بدون ما تلمس بيانات المالك
```powershell
$env:HASAD_DATA='D:\.tmp\hasad-test'      # مجلد بيانات منفصل للتجربة
Start-Process D:\projects\hasad\desktop\release\win-unpacked\Hasad.exe
```
- السيرفر بيشتغل على `http://127.0.0.1:37321` (أو أول منفذ فاضي)، والسجل بـ `<مجلد البيانات>\hasad.log`.
- الدخول الأول بنسخة فاضية: `admin` / `Hasad@2026`.
- **انتبه:** نوافذ التجربة بتطلع على شاشة المالك. سكّرها بعد التجربة، ولا تشغّل التجربة ونسخة المالك بنفس الوقت (قفل النسخة الواحدة).

---

## 5. كيف يشتغل البرنامج المثبّت (`desktop/main.js`)

1. يختار **مجلد البيانات**: `D:\HasadData` ثم `E:\HasadData` ثم `F:\HasadData` ثم `C:\ProgramData\Hasad`، أول قرص فيه 1 GB فاضي على الأقل. وإذا في بيانات موجودة على أي واحد يكمل عليها. (مسارات إنجليزية فقط لأن Postgres ما يقبل حروف عربية.)
2. إذا البرنامج مثبّت بمسار فيه حروف عربية: ينسخ محرك Postgres لمرة وحدة إلى `<البيانات>\engine` ويشتغل منه (عبر `module.registerHooks`).
3. يشغّل Postgres المدمج (UTF8)، ينشئ قاعدة `hasad`، ويطبّق الترحيلات من `app\migrations` (جدول `_hasad_migrations`).
4. يشغّل السيرفر المجمّع `app\server.mjs` ويفتح النافذة. يمسح ذاكرة Service Worker/الكاش كل مرة (لتفادي شاشة "Failed to fetch dynamically imported module" بعد التحديث).
5. `config.json` بمجلد البيانات فيه `jwtSecret` و `dbPassword` (يتولدون أول مرة). `BACKUP_KEY` مضمّن بالبناء من `backend\.env` (`app\defaults.json`).
6. إذا وُجد `app\seed.hsd` بالبناء، يسترجعه أول مرة فقط (نستخدمه فقط لو بدنا نسخة فيها بيانات جاهزة).

**المجلدات بمجلد البيانات:** `db\` (قاعدة البيانات)، `backups\` (نسخة احتياطية يومية كملف `.hsd` + بنفس الوقت داخل القاعدة)، `uploads\` (قديم)، `engine\` (عند الحاجة)، `hasad.log`.

**ملفات الأوراق والصور:** محفوظة داخل قاعدة البيانات (عمود `data` بجدول `documents`)، مش ملفات على القرص.

---

## 6. الميزات المنجزة (وأين موجودة)

| الميزة | السيرفر | الواجهة |
|---|---|---|
| تسجيل الدخول، تغيير كلمة السر | `modules/auth` | `features/auth`, `features/profile` |
| الشهداء: إضافة بخطوات (بيانات → زوجات → أبناء → وكيل/دفع → أوراق → مراجعة)، تعديل، حذف للأرشيف | `modules/martyrs` | `features/martyrs/MartyrWizardPage.tsx` |
| حقول الشهيد: صورة، الحالة (شهيد/أسير/مفقود)، مصدر الدخل، جهة العمل، الرتبة، نوع وملكية السكن، سيرة PDF/Word | `martyrs.dto/service`, `documents.service` | `MartyrWizardPage`, `PhotoPicker.tsx`, `DocumentsPanel.tsx` |
| ملف الأسرة الكامل بتبويبات (بيانات، أيتام، أوراق + أوراق أخرى بعنوان، استفادات، زيارات، السجل الزمني) | | `FamilyFilePage.tsx` |
| الأوراق الثبوتية ونسبة الاكتمال، أوراق إضافية بعنوان | `documents.service` | `DocumentsPanel.tsx` |
| الزوجات/الأرامل: الحالة (أرملة / تزوجت + تاريخ / متوفاة + تاريخ)، أيقونة امرأة | `modules/widows`, `wifeStatusData()` بـ `martyrs.dto.ts` | `features/widows` (`WifeStatusFields.tsx`) |
| الأيتام: حسب الأسرة / الكل، شهادة ميلاد + صورة اليتيم (اختياري)، تعديل/حذف | `modules/orphans` | `features/orphans/OrphansPage.tsx` |
| الاستفادات: فردي، توزيع جماعي، دفعات، كشف توقيع، حذف دفعة | `modules/benefits` | `features/benefits` |
| **جدول الزيارات** (قائمة + تقويم، حالات: مجدولة/تمت/ألغيت، متأخرة، تصدير) | `modules/visits` | `features/visits/VisitsPage.tsx` + تبويب بملف الأسرة |
| فلترة مفصّلة بكل قسم | `buildWhere` بكل service | الشهداء (فلترة متقدمة)، الأيتام، الأرامل، الاستفادات، الزيارات |
| الإحصائيات: رسمة وحدة بأزرار لاختيار الموضوع (حسب طلب المالك) | `modules/stats` | `features/dashboard` |
| التنبيهات (أوراق ناقصة، أيتام قرب 18، أسر بدون استفادة، تكرار هوية/اسم، النسخ الاحتياطي) | `modules/alerts` | `features/alerts` |
| الموظفين: **رمز خاص لكل موظف** (مثل R100، بدون تكرار، تحقق مباشر) + مصفوفة صلاحيات وقوالب | `modules/users` | `features/users/UsersPage.tsx` |
| الصلاحيات: لكل قسم view/create/update/delete/**excel**/**pdf** (PDF يشمل Word) | `common/auth/permissions.ts`, `auth.guard.ts` | `AuthContext.can()`، `ExportButtons` |
| التصدير Excel/PDF/Word **من نفس الفلاتر**، و**رمز واسم الموظف مطبوع على كل ملف** | `modules/export/export.service.ts` (Report blocks → HTML/PDF و docx) | `core/components/ui.tsx` |
| تقرير ملف الأسرة الكامل PDF/Word | `martyrs.service.familyReport` | زر بملف الأسرة |
| سجل التدقيق (مين، شو، متى، قبل/بعد) | `modules/audit` | `features/audit` |
| الأرشيف والاسترجاع | soft delete بالـ BaseRepository | `features/archive` |
| النسخ الاحتياطي: يومي تلقائي، يدوي، تنزيل، استرجاع من نسخة أو ملف | `modules/backups` | `features/backups` |
| **نقل البيانات بالفلاشة** بين أجهزة بدون نت: الموظف يصدّر (الجديد من آخر مرة أو الكل مع الصور) ملف `.hsy` مشفّر، والأدمن يستورد. دمج بدون تكرار: بالـ UUID، والأحدث (`updatedAt`) يكسب، والشهيد بنفس رقم الهوية بيندمج. رمز الموظف (`enteredBy`) على كل ملف أسرة/استفادة/زيارة | `modules/sync` | `features/sync/SyncPage.tsx` |
| التشفير المشترك (`.hsd` نسخ احتياطي `HSD1`، و`.hsy` نقل `HSY1`): AES-256-GCM + gzip. **لا تغيّر الصيغة** (في اختبار توافق) | `common/utils/sealed-file.ts` | |
| لغتين + وضع فاتح/داكن | | `app/i18n`, `Providers.tsx` |

---

## 7. شغل جزئي / ناقص

- **الأرشيف:** ما فيه استرجاع للزيارات المحذوفة من الواجهة (الـ API موجود: `POST /visits/:id/restore`).
- **التنبيهات:** ما بتشمل الزيارات المتأخرة بعد (البيانات موجودة بـ `/visits/summary`).
- **الإحصائيات:** ما فيها رسم للزيارات أو حالات الزوجات/الأسرى.
- **ملف التثبيت غير موقّع** (يطلع تحذير SmartScreen: More info → Run anyway).
- **ما في تحديث تلقائي:** كل تحديث = ملف تثبيت جديد يثبّت فوق القديم (البيانات بمجلد منفصل وما تنمسح).
- **سجل التدقيق** ما بيعرض رمز الموظف (بيعرض الاسم).
- `Orphan export` يقبل كل الفلاتر الجديدة، لكن تصدير الأرامل ما فيه عمود تاريخ الوفاة منفصل (الحالة والتاريخ بنفس العمود).

---

## 8. مشاكل معروفة وملاحظات تقنية

1. **esbuild + mapped-types:** السيرفر مجمّع بملف واحد. `class-validator` و `class-transformer` **لازم يضلوا external** وموجودين بـ `desktop\node_modules`، وإلا `PartialType` ما يورث قواعد التحقق و `whitelist` يمسح كل حقول التعديل (كان هذا خطأ: تعديل الموظفين والإعدادات ما كان ينحفظ، انصلح).
2. **Electron 45:** تنزيل الـ binary ما بيصير تلقائياً مع npm الجديد (install-scripts محجوبة). إذا انمسح: `node node_modules\electron\install.js` داخل `desktop`.
3. **`asar: false`** بالبناء لأن `embedded-postgres` لازم يشغّل ملفات exe حقيقية.
4. **أسماء ASCII فقط** للوصف واسم الاختصار بـ `desktop/package.json` (العربي كان يطلع مخربط بالـ NSIS).
5. **قاعدة البيانات لازم UTF8** (`initdbFlags: --encoding=UTF8 --locale=C`)، وإلا الويندوز يعمل WIN1252 ويفشل الحفظ العربي.
6. ترحيلات Prisma تنطبق بالدسكتوب داخل `BEGIN/COMMIT`. `ALTER TYPE ... ADD VALUE` شغال، بس ما تستخدم القيمة الجديدة بنفس الترحيل.
7. PowerShell: تجنب `R` كاسم دالة (هو alias لـ `Invoke-History`)، وانتبه لـ `$` و backticks داخل template literals لما تعدل ملفات بـ `.Replace()`. الأفضل تستخدم أدوات التعديل المباشرة أو سكربت node.
8. ذاكرة الجهاز محدودة (≈8GB): استخدم `--singleThreaded` مع `tsc -b` و `NODE_OPTIONS=--max-old-space-size=900`. إذا Android Studio / Gradle شغال، البناء بيقع (سكّره أول).
9. بناء الواجهة للدسكتوب: `HASAD_DESKTOP_BUILD=1` بيشيل الـ PWA (ما إله داعي بدون نت، وبياخد ذاكرة). و`npmRebuild: false` بـ `desktop/package.json` لأن الإضافات الأصلية جاهزة.
10. **`.gitignore` القديم كان فيه `backups/`** فكان قسم النسخ الاحتياطي كله (`modules/backups` و `features/backups`) مش مرفوع على GitHub. انصلح، وصار `/backups/` و`*.hsd` و`*.hsy` بس (ملفات بيانات).
11. تحذير `pg` (client.query وهو مشغول) جاي من داخل Prisma adapter-pg، مش من كودنا.

---

## 9. الخطوات التالية (بالأولوية)

1. **تجربة ملف التثبيت الأخير على جهاز المالك وجهاز صاحبه** (رمز الموظف، الصلاحيات، الزيارات، الفلاتر، Word/Excel/PDF) وجمع الملاحظات. *البند 9 من رسالة المالك الأخيرة وصل فاضي، ممكن يكون في طلب إضافي.*
2. إضافة الزيارات المتأخرة/زيارات اليوم للتنبيهات ولوحة الإحصائيات.
3. استرجاع الزيارات المحذوفة من صفحة الأرشيف.
4. نسخ احتياطي تلقائي لمجلد خارجي (فلاشة/Google Drive) يختاره المستخدم.
5. إحصائيات حسب حالة الشهيد (شهيد/أسير/مفقود) والسكن ومصدر الدخل وحالة الزوجة.
6. توقيع ملف التثبيت (شهادة) أو على الأقل إضافة اسم الناشر.

---

## 10. قرارات أساسية

- **الدسكتوب أوفلاين فقط** (تم إلغاء الأونلاين). Postgres مدمج بدل SQLite عشان نحافظ على نفس السكيمة والميزات (enums، Bytes، Json، بحث).
- **الملفات داخل قاعدة البيانات** (Bytes) عشان النسخة الاحتياطية تكون ملف واحد كامل.
- **حذف ناعم** لكل السجلات (أرشيف قابل للاسترجاع) + سجل تدقيق لكل عملية.
- **IDs من الجهاز (UUID)** والحفظ بـ upsert (من أيام دعم الأوفلاين) + كشف تعارض بـ `clientUpdatedAt`.
- **صلاحية التصدير مقسومة:** `excel` و `pdf` (PDF يشمل Word). الصلاحية القديمة `export` تتحول تلقائياً للاثنين.
- **كل ملف مصدَّر عليه "أصدره: الرمز - الاسم · الوقت"** (عبر `request-context` + `ExportService.issuerLine`).
- **مسار البيانات خارج مجلد البرنامج** حتى إلغاء التثبيت أو التحديث ما يمسحها.
- **ملف التثبيت يُسلَّم فاضي** (بدون بيانات المؤسسة). أول دخول `admin` / `Hasad@2026` ويغيّرها فوراً.

---

## 11. بيانات مفيدة

- نسخة احتياطية من بيانات المؤسسة القديمة (من النسخة الأونلاين): `D:\HasadData-online-backup.hsd` (تنسترجع من صفحة النسخ الاحتياطي ← استرجاع من ملف).
- السيرفر الأونلاين القديم (ملغي): مشاريع Vercel `hasad-system` و `hasad-system-api` (فريق linkcom1) وقاعدة Neon `neon-almond-envelope`. ممكن حذفها لاحقاً إذا المالك بدو.
