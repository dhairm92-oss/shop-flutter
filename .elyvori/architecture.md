# متجر الأزياء العصري

منصة متجر ملابس متكاملة تضم سيرفر Express وPrisma مع SQLite، ولوحة تحكم للأدمن بـ React وTailwind، وبنية تطبيق Flutter مع Riverpod تدعم العربية والإنجليزية والوضع الليلي الكامل.

- **Project id:** `project`
- **Owner:** dhairm92@gmail.com
- **Revision:** 103
- **Updated:** 2026-11-08T16:08:00.953Z

## Targets

| Id | Kind | Path | Stack |
|---|---|---|---|
| backend | backend | `apps/backend` | typescript / express / none / none |
| admin | web | `apps/admin` | typescript / react / tailwind / react-query |
| mobile | flutter | `apps/mobile` | dart / flutter / material3 / riverpod |

## Architecture — clean-architecture

هيكلية متعددة الحزم (Monorepo) تشمل خلفية Express مع Prisma مهيأة لـ SQLite محلياً وجاهزة لـ PostgreSQL عند النشر، ولوحة تحكم React مع Tailwind تدعم الثيم الليلي والنهاري، وتطبيق Flutter مبني بـ Riverpod مجهز بأساسيات الثيم الديناميكي ودعم اللغتين والاتجاه من اليمين لليسار بدون استباق شاشات Figma.

| Module | Target | Layer | Path | Responsibility | Depends on |
|---|---|---|---|---|---|
| backend-core | backend | infrastructure | `apps/backend/src/core` | إدارة إعدادات السيرفر، معالجة الأخطاء، اتصال قاعدة البيانات Prisma والتحقق من التوكنات |  |
| backend-auth | backend | application | `apps/backend/src/modules/auth` | تسجيل المستخدمين والدخول وتوليد رموز JWT واستعادة كلمة السر | backend-core |
| backend-catalog | backend | domain | `apps/backend/src/modules/catalog` | إدارة المنتجات والأقسام والفلترة والبحث | backend-core |
| backend-commerce | backend | domain | `apps/backend/src/modules/commerce` | إدارة السلة، المفضلة، الطلبات، الدفع التجريبي، والعناوين | backend-core, backend-auth, backend-catalog |
| backend-interactions | backend | domain | `apps/backend/src/modules/interactions` | التقييمات والمراجعات وإشعارات المستخدمين | backend-core, backend-auth |
| admin-core | admin | infrastructure | `apps/admin/src/core` | عميل HTTP والتحكم بحالة الثيم الداكن والنهاري والتخزين المحلي | admin-design |
| admin-features | admin | presentation | `apps/admin/src/pages` | شاشات إدارة المنتجات، التصنيفات، الطلبات، المستخدمين والتقييمات | admin-core, admin-design |
| mobile-core | mobile | shared | `apps/mobile/lib/core` | إدارة الثيم الديناميكي (ThemeMode)، حفظ التفضيلات، ودعم التدويل RTL للعربية والإنجليزية | mobile-design |
| admin-design | admin | presentation | `apps/admin/src/design` | Generated from Figma: views, design tokens, assets. Rewritten by every design sync. |  |
| mobile-design | mobile | presentation | `apps/mobile/lib/design` | Generated from Figma: views, design tokens, assets. Rewritten by every design sync. |  |
| backend-onboarding | backend | domain | `apps/backend/src/modules/onboarding` | Handles onboarding slides data storage, public retrieval, and admin CRUD endpoints | backend-core |
| mobile-services | mobile | shared | `apps/mobile/lib/services` | HTTP client with device identifier, API exception wrapping, and backend endpoint calls | mobile-design |
| backend-legal | backend | domain | `apps/backend/src/modules/legal` | Manage legal documents, terms of service, and privacy policies | backend-core |
| backend-storefront | backend | domain | `apps/backend/src/modules/storefront` | JSON-file storage with seed data, services, controller and routes for storefront items, categories and device favourites, including admin-guarded management. | backend-core |
| backend-mail | backend | infrastructure | `apps/backend/src/modules/mail` | MailSender interface, console, SMTP and Resend senders, bilingual reset e-mail template and the env-driven provider factory | backend-core |
| backend-cart | backend | domain | `apps/backend/src/modules/cart` | Device-scoped storefront cart: Prisma repository, service, device and admin routes. | backend-core, backend-storefront |
| backend-addresses | backend | domain | `apps/backend/src/modules/addresses` | Stores and serves device delivery addresses, with device-scoped CRUD and an admin list and delete | backend-core |

## Data — sqlite

### User

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| email | string |  |
| passwordHash | string |  |
| name | string |  |
| role | enum | CUSTOMER/ADMIN |
| createdAt | datetime |  |
| updatedAt | datetime |  |

### Category

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| nameAr | string |  |
| nameEn | string |  |
| slug | string |  |
| createdAt | datetime |  |

### Product

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| categoryId | uuid |  |
| titleAr | string |  |
| titleEn | string |  |
| descriptionAr | text |  |
| descriptionEn | text |  |
| price | decimal |  |
| stock | int |  |
| images | json |  |
| createdAt | datetime |  |

### CartItem

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| userId | uuid |  |
| productId | uuid |  |
| quantity | int |  |
| size | string |  |
| color | string |  |
| createdAt | datetime |  |

### Favorite

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| userId | uuid |  |
| productId | uuid |  |
| createdAt | datetime |  |

### Order

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| userId | uuid |  |
| totalAmount | decimal |  |
| status | enum | PENDING/PROCESSING/SHIPPED/DELIVERED/CANCELLED |
| addressId | uuid |  |
| paymentStatus | string |  |
| createdAt | datetime |  |

### OrderItem

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| orderId | uuid |  |
| productId | uuid |  |
| quantity | int |  |
| unitPrice | decimal |  |
| size | string |  |
| color | string |  |

### Address

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| userId | uuid |  |
| title | string |  |
| city | string |  |
| street | string |  |
| phone | string |  |
| isDefault | bool |  |

### Review

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| userId | uuid |  |
| productId | uuid |  |
| rating | int |  |
| comment | text |  |
| createdAt | datetime |  |

### Notification

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| userId | uuid |  |
| titleAr | string |  |
| titleEn | string |  |
| bodyAr | text |  |
| bodyEn | text |  |
| isRead | bool |  |
| createdAt | datetime |  |

### OnboardingSlide

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| title | string |  |
| buttonText | string |  |

### LegalDocument

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| slug | string |  |
| title | string |  |
| content | text |  |
| updatedAt | datetime |  |

### StoreItem

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| regularFitSlogan | string |  |
| price | string |  |
| image | string |  |
| category | string |  |
| createdAt | datetime |  |

### StoreCategory

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| name | string |  |

### StoreFavorite

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| deviceId | string |  |
| itemId | uuid |  |
| createdAt | datetime |  |

### PasswordResetCode

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| email | string |  |
| codeHash | string |  |
| attempts | int |  |
| expiresAt | datetime |  |
| lastSentAt | datetime |  |
| createdAt | datetime |  |

### PasswordResetToken

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| email | string |  |
| tokenHash | string |  |
| expiresAt | datetime |  |
| usedAt | datetime |  |
| createdAt | datetime |  |

### StoreReview

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| itemId | uuid |  |
| deviceId | string |  |
| authorName | string |  |
| rating | int |  |
| comment | text |  |
| createdAt | datetime |  |

### LegalPolicy

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| slug | string |  |
| title | string |  |
| content | text |  |
| updatedAt | datetime |  |

### StoreItemSize

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| itemId | uuid |  |
| title | string |  |
| sortOrder | int |  |

### StoreCartItem

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| deviceId | string |  |
| itemId | uuid |  |
| quantity | int |  |
| size | string |  |
| createdAt | datetime |  |

### StoreAddress

| Field | Type | Notes |
|---|---|---|
| id | uuid | PK |
| deviceId | string |  |
| title | string |  |
| city | string |  |
| street | string |  |
| phone | string |  |
| latitude | decimal |  |
| longitude | decimal |  |
| isDefault | bool |  |
| createdAt | datetime |  |

## API (rest)

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/api/auth/register` | public | إنشاء حساب عميل جديد |
| POST | `/api/auth/login` | public | تسجيل الدخول وإرجاع رمز JWT |
| POST | `/api/auth/forgot-password` | public | طلب استعادة كلمة السر |
| POST | `/api/auth/reset-password` | public | تعيين كلمة سر جديدة بالرمز |
| GET | `/api/products` | public | عرض قائمة المنتجات مع الفلترة والبحث |
| GET | `/api/products/:id` | public | عرض تفاصيل منتج معين |
| POST | `/api/products` | admin | إضافة منتج جديد بواسطة الأدمن |
| PUT | `/api/products/:id` | admin | تعديل منتج بواسطة الأدمن |
| DELETE | `/api/products/:id` | admin | حذف منتج بواسطة الأدمن |
| GET | `/api/categories` | public | عرض جميع الأقسام والتصنيفات |
| POST | `/api/categories` | admin | إنشاء قسم جديد بواسطة الأدمن |
| GET | `/api/cart` | user | جلب عناصر سلة التسوق للمستخدم |
| POST | `/api/cart/items` | user | إضافة عنصر إلى سلة التسوق |
| DELETE | `/api/cart/items/:id` | user | حذف عنصر من سلة التسوق |
| GET | `/api/favorites` | user | عرض المنتجات المفضلة للمستخدم |
| POST | `/api/favorites/toggle` | user | إضافة أو إزالة منتج من المفضلة |
| POST | `/api/orders` | user | إنشاء طلب جديد وتنفيذ الدفع التجريبي |
| GET | `/api/orders` | user | استعراض طلبات المستخدم الحالية والسابقة |
| GET | `/api/orders/:id` | user | تتبع تفاصيل وحالة الطلب |
| GET | `/api/admin/orders` | admin | عرض جميع طلبات المتجر للأدمن |
| PATCH | `/api/admin/orders/:id/status` | admin | تحديث حالة الطلب للأدمن |
| GET | `/api/addresses` | user | جلب قائمة عناوين الشحن للمستخدم |
| POST | `/api/addresses` | user | إضافة عنوان جديد |
| GET | `/api/reviews/product/:productId` | public | عرض مراجعات منتج معين |
| POST | `/api/reviews` | user | إضافة تقييم ومراجعة للمنتج |
| DELETE | `/api/admin/reviews/:id` | admin | حذف تقييم مسيء بواسطة الأدمن |
| GET | `/api/notifications` | user | عرض إشعارات المستخدم |
| GET | `/api/admin/users` | admin | استعراض قائمة المستخدمين والعملاء للأدمن |
| PUT | `/api/categories/:id` | admin | Admin updates a category's nameAr, nameEn and slug; returns 404 if it is missing and 400 on invalid input |
| DELETE | `/api/categories/:id` | admin | Admin deletes a category; returns 409 with a clear message if it still has products |
| GET | `/api/admin/reviews` | admin | Admin lists all reviews with customer name and product, with optional rating and productId filters, for the admin Reviews page |
| GET | `/api/onboarding` | public | Retrieve all onboarding slides with seed fallback |
| GET | `/api/onboarding/:id` | public | Get single onboarding slide by ID |
| POST | `/api/admin/onboarding` | admin | Create new onboarding slide |
| PUT | `/api/admin/onboarding/:id` | admin | Update onboarding slide by ID |
| DELETE | `/api/admin/onboarding/:id` | admin | Delete onboarding slide by ID |
| GET | `/api/legal` | public | List terms, privacy policy, and cookie documents |
| GET | `/api/legal/:slug` | public | Get specific legal document by slug |
| POST | `/api/admin/legal` | admin | Create legal document |
| PUT | `/api/admin/legal/:id` | admin | Update legal document by id |
| DELETE | `/api/admin/legal/:id` | admin | Delete legal document by id |
| POST | `/api/auth/resend-code` | public | Resend 4 digit verification code to email |
| POST | `/api/auth/social-login` | public | Social login via Google or Facebook |
| GET | `/api/store/items` | public | List storefront items, optionally filtered by ?q= search text and ?category= |
| GET | `/api/store/items/:id` | public | Get one storefront item |
| GET | `/api/store/categories` | public | List storefront categories |
| GET | `/api/store/favorites` | user | List the favourite items of the device in x-device-id |
| POST | `/api/store/favorites/toggle` | user | Add or remove a favourite for the device in x-device-id |
| POST | `/api/admin/store/items` | admin | Create a storefront item |
| PUT | `/api/admin/store/items/:id` | admin | Update a storefront item |
| DELETE | `/api/admin/store/items/:id` | admin | Delete a storefront item and its favourites |
| POST | `/api/admin/store/categories` | admin | Create a storefront category |
| PUT | `/api/admin/store/categories/:id` | admin | Update a storefront category |
| DELETE | `/api/admin/store/categories/:id` | admin | Delete a storefront category |
| GET | `/api/admin/store/favorites` | admin | List all favourites made by devices |
| POST | `/api/auth/verify-reset-code` | public | Verify the 4-digit reset code for an email and return a short-lived single-use resetToken |
| GET | `/api/store/items/:id/reviews` | public | List reviews of a storefront item with count, average and per-rating breakdown |
| POST | `/api/store/items/:id/reviews` | public | Add a star rating and comment to a storefront item as the calling device |
| POST | `/api/admin/uploads` | admin | Upload a product picture (multipart, multer), save it in public/images and return its url |
| GET | `/api/store/items/:id/sizes` | public | List the selectable sizes of a storefront item ordered by sortOrder |
| POST | `/api/admin/store/sizes` | admin | Create a size for a storefront item |
| PUT | `/api/admin/store/sizes/:id` | admin | Update a size title or order |
| DELETE | `/api/admin/store/sizes/:id` | admin | Delete a size |
| GET | `/api/admin/store/sizes` | admin | List all sizes with their item for the admin table |
| GET | `/api/store/cart` | public | List the cart of the calling device with subtotal and item count |
| POST | `/api/store/cart/items` | public | Add an item to the device cart or increase its quantity |
| PATCH | `/api/store/cart/items/:id` | public | Set the quantity of a cart row owned by the device |
| DELETE | `/api/store/cart/items/:id` | public | Remove a cart row owned by the device |
| GET | `/api/admin/store/carts` | admin | List all device cart rows for the admin |
| GET | `/api/store/addresses` | public | List the addresses of the calling device, default first |
| POST | `/api/store/addresses` | public | Create an address for the calling device |
| PUT | `/api/store/addresses/:id` | public | Update an address owned by the calling device |
| DELETE | `/api/store/addresses/:id` | public | Delete an address owned by the calling device |
| PATCH | `/api/store/addresses/:id/default` | public | Make an address the only default of the calling device |
| GET | `/api/admin/store/addresses` | admin | List the addresses of all devices |
| DELETE | `/api/admin/store/addresses/:id` | admin | Delete any address |

## Screens

| # | Screen | Target | Route | Path | On the screen |
|---|---|---|---|---|---|
| 1 | تسجيل دخول الأدمن | admin | `/login` | `apps/admin/src/pages/LoginPage.jsx` | بطاقة تسجيل الدخول · حقل البريد الإلكتروني · حقل كلمة المرور · زر تسجيل الدخول · زر تبديل المظهر الليلي والنهاري |
| 2 | إدارة المنتجات | admin | `/products` | `apps/admin/src/pages/ProductsPage.jsx` | شريط الأدوات العلوي مع زر الإضافة والبحث · جدول المنتجات مع الصور والأسعار والكميات · نافذة منبثقة لإنشاء وتعديل المنتج · أزرار الإجراءات تعديل وحذف |
| 3 | إدارة التصنيفات | admin | `/categories` | `apps/admin/src/pages/CategoriesPage.jsx` | نموذج إضافة تصنيف جديد · قائمة التصنيفات الحالية · إحصائيات المنتجات لكل قسم · أزرار الحذف والتعديل |
| 4 | إدارة الطلبات | admin | `/orders` | `apps/admin/src/pages/OrdersPage.jsx` | فلاتر حالة الطلب · جدول الطلبات مع معرف العميل والمبلغ الإجمالي والتاريخ · قائمة منسدلة لتغيير حالة الطلب · عارض تفاصيل منتجات الطلب وعنوان التوصيل |
| 5 | إدارة المستخدمين | admin | `/users` | `apps/admin/src/pages/UsersPage.jsx` | شريط البحث عن المستخدمين · جدول حسابات العملاء والصلاحيات وتاريخ التسجيل · شارت إجمالي عدد المسجلين |
| 6 | إدارة التقييمات | admin | `/reviews` | `apps/admin/src/pages/ReviewsPage.jsx` | فلتر التقييمات حسب النجوم والمنتج · قائمة المراجعات مع اسم العميل والتعليق والتقييم · زر حذف المراجعة |
| 7 | Onboarding | mobile |  | `apps/mobile/lib/design/screens/onboarding_view.dart` | Element · Define yourself in your unique way. (text) · Image · Container |
| 8 | Sign Up | mobile |  | `apps/mobile/lib/design/screens/sign_up_view.dart` | Create an account (text) · Let’s create your account. (text) · Text Field · Text Field · Text Field · By signing up you agree to our Terms, Pr (text) · Button · Container · Google · Facebook · Already have an account? Log In (text) |
| 9 | Splash | mobile |  | `apps/mobile/lib/design/screens/splash_view.dart` | Element · Vector · Component 1 |
| 10 | Login | mobile |  | `apps/mobile/lib/design/screens/login_view.dart` | Login to your account (text) · It’s great to see you again. (text) · Text Field · Text Field · Forgot your password? Reset your passwor (text) · Button · Container · Google · Facebook · Don’t have an account? Join (text) |
| 11 | Forgot Password | mobile |  | `apps/mobile/lib/design/screens/forgot_password_view.dart` | Arrow · Frame 23 · Text Field · Button |
| 12 | Onboarding Slides Admin | admin | `/admin/onboarding` | `apps/admin/src/pages/OnboardingAdminPage.jsx` | Admin header with token storage indicator · Onboarding slides table with slide title and action button text · Slide create and edit form with text validation · Inline delete confirmation dialog with Yes and Cancel actions |
| 13 | Verification Code | mobile |  | `apps/mobile/lib/design/screens/verification_code_view.dart` | Frame 23 · Arrow · Text Field · Text Field · Text Field · Text Field · Button · Email not received? Resend code (text) |
| 14 | Reset Password | mobile |  | `apps/mobile/lib/design/screens/reset_password_view.dart` | Arrow · Frame 23 · Text Field · Text Field · Button |
| 15 | Admin Legal Policies Management | admin | `/admin/legal` | `apps/admin/src/pages/LegalAdminPage.jsx` | Admin header with token storage indicator · Legal policy documents table with title, slug, and modified date · Policy create and edit form with content validation · Inline delete confirmation dialog with Yes and Cancel actions |
| 16 | Homepage | mobile |  | `apps/mobile/lib/design/screens/homepage_view.dart` | Product Card (Horizontal) · Product Card (Horizontal) · Container · Group 6 · Text Field · Button · Button · Button · Button · Button · Product Card (Horizontal) · Product Card (Horizontal) |
| 17 | Store Items | admin | `/store/items` | `apps/admin/src/pages/StoreItemsPage.jsx` | Token field kept in localStorage · Items table with slogan, price, category and image · Add and edit form · Inline Yes / Cancel delete confirmation |
| 18 | Store Categories | admin | `/store/categories` | `apps/admin/src/pages/StoreCategoriesPage.jsx` | Categories table · Add and edit form · Inline Yes / Cancel delete confirmation |
| 19 | Store Favourites | admin | `/store/favorites` | `apps/admin/src/pages/StoreFavoritesPage.jsx` | Favourites table with device id, item slogan and date |
| 20 | Product Details | mobile |  | `apps/mobile/lib/design/screens/product_details_view.dart` | Frame 21 · REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · image · activity-heart · Frame 19 · Container · Arrow · Details (text) · Bell |
| 21 | Reviews | mobile |  | `apps/mobile/lib/design/screens/reviews_view.dart` | Line 6 · Star · Star · Star · Star · Star · Arrow · Reviews (text) · Bell · Line 2 · Line 3 · 4.0 (text) |
| 22 | Overview | admin | `/` | `apps/admin/src/pages/OverviewPage.jsx` | Page title and date context · KPI cards for products, orders, users and revenue with animated numbers and sparklines · Sales chart card · Orders-by-status chart card · Latest orders table · Low-stock products list |
| 23 | Store Sizes | admin | `/store/sizes` | `apps/admin/src/pages/StoreSizesPage.jsx` | Token field kept in localStorage · Sizes table with item and size title · Add and edit form · Inline Yes / Cancel delete confirmation |
| 24 | Saved Items | mobile |  | `apps/mobile/lib/design/screens/saved_items_view.dart` | Container · Arrow · Saved Items (text) · Bell · Product Card (Horizontal) · Product Card (Horizontal) · Product Card (Horizontal) · Product Card (Horizontal) · Product Card (Horizontal) · Product Card (Horizontal) |
| 25 | Saved Items- Empty | mobile |  | `apps/mobile/lib/design/screens/saved_items_empty_view.dart` | Container · Arrow · Saved Items (text) · Bell · Frame 35 · Line 2 |
| 26 | Search | mobile |  | `apps/mobile/lib/design/screens/search_view.dart` | Text Field · Arrow · Search (text) · Bell · Recent Searches (text) · Clear all (text) · Line 2 · Line 3 · Line 4 · Line 5 · Line 6 · Group 15 |
| 27 | Notifications | mobile |  | `apps/mobile/lib/design/screens/notifications_view.dart` | Group 14 · Line 2 · Today (text) · Frame 28 · Line 3 · Yesterday (text) · Frame 29 · Line 4 · Frame 30 · Line 5 · June 7, 2023 (text) · Frame 31 |
| 28 | Notifications | mobile |  | `apps/mobile/lib/design/screens/notifications2_view.dart` | Product Card (Horizontal) · Product Card (Horizontal) · Container · Discover (text) · Bell · Text Field · Button · Button · Button · Button · Button · Product Card (Horizontal) |
| 29 | Notifications | mobile |  | `apps/mobile/lib/design/screens/notifications3_view.dart` | Container · Arrow · Notifications (text) · Bell · Line 2 · General Notifications (text) · Toggle Switch · Line 2 · Toggle Switch · Sound (text) · Line 3 · Toggle Switch |
| 30 | Filters | mobile |  | `apps/mobile/lib/design/screens/filters_view.dart` | Product Card (Horizontal) · Product Card (Horizontal) · Container · Group 6 · Text Field · Button · Button · Button · Button · Button · Product Card (Horizontal) · Product Card (Horizontal) |
| 31 | My Cart | mobile |  | `apps/mobile/lib/design/screens/my_cart_view.dart` | REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Sub-total (text) · $ 5,870 (text) · VAT (%) (text) · $ 0.00 (text) · Shipping fee (text) |
| 32 | Store Carts | admin | `/store/carts` | `apps/admin/src/pages/StoreCartsPage.jsx` | Page title · Token field kept in localStorage · Carts table with device id, item title, quantity, size and date · Loading, empty and error states |
| 33 | Checkout | mobile |  | `apps/mobile/lib/design/screens/checkout_view.dart` | REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Group 7 · Line 2 · Line 4 · Line 5 · Button · Button · Delivery Address (text) · Change (text) |
| 34 | Address | mobile |  | `apps/mobile/lib/design/screens/address_view.dart` | REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Group 7 · Line 2 · Button · Button · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) |
| 35 | New Address | mobile |  | `apps/mobile/lib/design/screens/new_address_view.dart` | REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Arrow · New Address (text) · Bell · Map · Location-filled · Filters (Drawer) |
| 36 | Store Addresses | admin | `/store/addresses` | `apps/admin/src/pages/StoreAddressesPage.jsx` | Page title · Token field kept in localStorage · Addresses table with device id, title, city, street, phone, default flag and date · Inline Yes / Cancel delete confirmation · Loading, empty and error states |
| 37 | My Orders - Ongoing | mobile |  | `apps/mobile/lib/design/screens/my_orders_ongoing_view.dart` | Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Arrow · My Orders (text) · Bell |
| 38 | My Orders - Completed | mobile |  | `apps/mobile/lib/design/screens/my_orders_completed_view.dart` | Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Arrow · My Orders (text) · Bell |
| 39 | My Orders - Ongoing -  Empty | mobile |  | `apps/mobile/lib/design/screens/my_orders_ongoing_empty_view.dart` | REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Arrow · My Orders (text) · Bell · Container · Toggle Button · Box-duotone · No Ongoing Orders! (text) · You don’t have any ongoing orders at thi (text) |
| 40 | My Orders - Completed - Review | mobile |  | `apps/mobile/lib/design/screens/my_orders_completed_review_view.dart` | Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · Product Card (Cart) · REGULAR FIT COLOR BLOCK (text) · REGULAR FIT V-NECK (text) · PKR 1,690 (text) · PKR 1,290 (text) · Arrow · My Orders (text) · Bell |

## Design colors

- **primary:** `#0C94091A`
- **background:** `#F8FAFC`
- **surface:** `#19191933`
- **text:** `#0F172A`
- **accent:** `#1877F2`
- **primary-0:** `#FFFFFF`
- **primary-900:** `#1A1A1A`
- **primary-500:** `#808080`
- **primary-100:** `#E6E6E6`
- **primary-400:** `#999999`
- **primary-200:** `#CCCCCC`
- **success-green:** `#0C9409`
- **label-color-light-primary:** `#000000`
- **default-systemblue-light:** `#007AFF`
- **error-red:** `#ED1010`
- **surface-2:** `#D1D3D9`

## Requirements

### REQ-001 — نظام المصادقة والحسابات (must, approved)

- [ ] إمكانية إنشاء حساب جديد وتسجيل الدخول بـ JWT
- [ ] دعم وظيفة استعادة كلمة السر وتحديثها
- [ ] تشفير كلمات المرور وحماية المسارات الحساسة

### REQ-002 — إدارة وعرض كتالوج المنتجات والتصنيفات (must, approved)

- [ ] إرجاع المنتجات مع إمكانية الفلترة حسب التصنيف والبحث بالنص
- [ ] دعم النصوص باللغتين العربية والإنجليزية في تفاصيل المنتج

### REQ-003 — المفضلة والتقييمات (should, approved)

- [ ] إضافة وإزالة المنتجات من المفضلة للمستخدم المصرح له
- [ ] إمكانية تقييم المنتجات من 1 إلى 5 مع كتابة تعليق وعرض التقييمات للجميع

### REQ-004 — سلة التسوق (must, approved)

- [ ] إضافة وتعديل وحذف منتجات السلة مع تحديد القياس واللون والكمية
- [ ] حساب الإجمالي بشكل دقيق

### REQ-005 — الطلبات والدفع التجريبي والعناوين (must, approved)

- [ ] إدارة عناوين التوصيل واختيار العنوان الافتراضي
- [ ] تنفيذ عملية شراء تجريبية (Mock Checkout) بنجاح وإنشاء طلب بحالة مبدئية
- [ ] تتبع سجل الطلبات وتفاصيلها

### REQ-006 — نظام الإشعارات (could, approved)

- [ ] إرسال وتخزين إشعارات المستخدم عند تحديث حالة الطلبات
- [ ] إمكانية استعراض الإشعارات وتحديد المقروء منها

### REQ-007 — لوحة تحكم المشرف والوضع الليلي (must, approved)

- [ ] لوحة React Tailwind تدعم الوضع الداكن والنهاري مع حفظ الاختيار
- [ ] إدارة كاملة للمنتجات والأقسام وتحديث حالات الطلبات ومراجعة المستخدمين والتقييمات

### REQ-008 — بنية تطبيق Flutter والثيم الكامل والتعريب (must, approved)

- [ ] إعداد Flutter بـ Riverpod يدعم ThemeMode (فاتح / غامق / حسب النظام)
- [ ] حفظ خيار الثيم في SharedPreferences وثباته بعد إعادة التشغيل
- [ ] الاعتماد التام على ألوان ThemeData بدون ألوان ثابتة مشفرة في الواجهات
- [ ] دعم كامل للعربية والإنجليزية مع تبديل تلقائي لاتجاه RTL/LTR دون استباق شاشات Figma

### REQ-009 — Admin session handling and error reporting (must, approved)

- [ ] Any admin API call that returns 401 or 403 clears the stored session and redirects the user to /login
- [ ] Network failures, server errors (5xx) and wrong credentials each show a distinct, clear message
- [ ] Every fetch in the admin app is wrapped in try/catch and never leaves an unhandled rejection
- [ ] Admin login succeeds only when the returned user.role === 'ADMIN'; a CUSTOMER login is rejected with a clear message and no session is stored

### REQ-010 — Product validation in admin form and backend (must, approved)

- [ ] The admin product form rejects price <= 0 or non-numeric, and shows the error next to the price field
- [ ] The admin product form rejects stock that is not a whole number >= 0, and shows the error next to the stock field
- [ ] The admin product form rejects empty names (titleAr, titleEn) and shows the error next to each field
- [ ] POST /api/products and PUT /api/products/:id return 400 with a clear message when price <= 0, stock is not an integer >= 0, or titleAr/titleEn is empty
- [ ] Valid product payloads still create and update products successfully (201/200)

### REQ-011 — Secure registration and admin bootstrap from environment (must, approved)

- [ ] POST /api/auth/register ignores any role value in the request body and always creates a user with role CUSTOMER
- [ ] A register request containing role ADMIN returns a successful response and the created user has role CUSTOMER
- [ ] On startup, if no user with role ADMIN exists, one admin is created from ADMIN_EMAIL and ADMIN_PASSWORD
- [ ] On startup, if an ADMIN already exists, no additional admin is created, so repeated restarts never create duplicates
- [ ] If ADMIN_EMAIL or ADMIN_PASSWORD is missing and no admin exists, startup logs a clear warning and creates no admin
- [ ] The admin password is stored only as a hash and no credentials are hard-coded in the source
- [ ] Environment variables are loaded from apps/backend/.env with dotenv
- [ ] apps/backend/.env.example is provided with placeholder values only for ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET and DATABASE_URL, and the real .env is git-ignored

### REQ-012 — Persistent data storage with Prisma and SQLite (must, approved)

- [ ] apps/backend/src/core/db.ts uses @prisma/client with the SQLite datasource defined in prisma/schema.prisma instead of an in-memory Map
- [ ] The exported db API keeps the same function names and signatures, so no service file needs to change
- [ ] Data written through the db API is still present after the server or process restarts
- [ ] prisma and @prisma/client are listed in apps/backend/package.json, with scripts to generate the client and push the schema
- [ ] All existing backend tests still pass, and each test run uses a separate SQLite database that is cleaned between tests

### REQ-013 — Admin category update and delete (must, approved)

- [ ] PUT /api/categories/:id with a valid admin token updates nameAr, nameEn and slug and returns 200 with the updated category
- [ ] PUT /api/categories/:id for an unknown id returns 404, and invalid or empty nameAr, nameEn or slug returns 400
- [ ] DELETE /api/categories/:id with a valid admin token on a category with no products returns 204 and the category no longer appears in GET /api/categories
- [ ] DELETE /api/categories/:id on a category that still has products returns 409 with a clear message and the category is kept
- [ ] PUT and DELETE /api/categories/:id return 403 for a CUSTOMER token and 401 without a token

### REQ-014 — Admin app and backend route parity (must, approved)

- [ ] Every API route called from apps/admin/src/pages and apps/admin/src/core/api.js exists in the backend with the same method and path
- [ ] Each route added during the audit is admin-protected where the admin app needs it and has at least one passing test
- [ ] The Reviews page can load all reviews with the customer name and product, and filter them by stars and product, via GET /api/admin/reviews

### REQ-015 — Splash screen auto-navigation to Onboarding (must, approved)

- [ ] apps/mobile/lib/screens/splash_screen.dart initiates a 5-second timer upon initialization
- [ ] Upon timer completion, Navigator.pushReplacementNamed is called targeting DesignRoutes.onboarding
- [ ] The timer is safely canceled inside the dispose method to prevent memory leaks and late navigation
- [ ] A widget test validates that after 5 seconds the onboarding route is pushed and that disposal cancels the timer

### REQ-016 — Backend Onboarding Slides Storage and REST Endpoints with Admin Security (must, approved)

- [ ] JSON file repository persists onboarding slides under data/ and seeds 'Define yourself in your unique way.' with 'Get Started' when empty.
- [ ] Public GET /api/onboarding and GET /api/onboarding/:id return single consistent JSON envelope structure.
- [ ] isLocalAddress(ip) detects 127.0.0.1, ::1, and ::ffff:127.0.0.1 and is directly unit-tested.
- [ ] Admin routes /api/admin/onboarding require x-admin-token matching process.env.ADMIN_TOKEN or localhost connection when unset.
- [ ] Endpoints support CORS and answer on process.env.PORT || 3000.

### REQ-017 — Admin Dashboard Onboarding Slides Management (must, approved)

- [ ] Renders table listing onboarding slides with title and button text.
- [ ] Provides add and edit form for onboarding slides sending x-admin-token header from localStorage.
- [ ] Inline Yes / Cancel confirmation is used for deletion without invoking window.confirm.
- [ ] Vitest tests verify rendering, form submission, and delete confirmation with mocked fetch.

### REQ-018 — Mobile ApiClient Service with Device Header and Typed Errors (must, approved)

- [ ] ApiClient uses http package and sends an x-device-id header on every request.
- [ ] Base URL defaults to http://localhost:3000 configurable via String.fromEnvironment('API_URL').
- [ ] Network and HTTP errors are transformed into typed ApiException instances without throwing raw exceptions to UI.
- [ ] Unit tests verify request headers, successful responses, and error handling with MockClient.

### REQ-019 — Mobile Onboarding Screen Interactivity and Behavior (must, approved)

- [ ] OnboardingScreen accepts an optional ApiClient instance parameter and defaults to ApiClient().
- [ ] Passes onGetStarted callback to OnboardingView that calls getOnboardingSlides() and displays feedback SnackBar.
- [ ] Catches failures gracefully and shows user-friendly error SnackBar without crashing.
- [ ] Widget test finds onGetStarted GestureDetector by ValueKey, invokes onTap, and asserts SnackBar display.

### REQ-020 — Backend Legal Content and Extended Auth Endpoints (must, approved)

- [ ] GET /api/legal returns all active legal policies including Terms, Privacy Policy, and Cookie Use seeded from initial texts
- [ ] GET /api/legal/:slug returns specific policy document content or 404 when not found
- [ ] POST /api/auth/resend-code accepts an email and issues a renewed 4-digit verification code response
- [ ] POST /api/auth/social-login accepts provider (Google/Facebook) token payload and returns JWT token and user info
- [ ] Admin endpoints POST/PUT/DELETE /api/admin/legal are secured via x-admin-token or verified local address

### REQ-021 — Admin Dashboard Legal Content Management (must, approved)

- [ ] Admin page at /admin/legal displays table of legal documents (Terms, Privacy Policy, Cookie Use)
- [ ] Inline form supports creating and updating policy titles, slugs, and markdown/text content
- [ ] Deletion provides inline Yes/Cancel confirmation modal without native browser dialogs
- [ ] Includes current admin token header from localStorage with clear feedback

### REQ-022 — Mobile ApiClient Auth, Resend and Policy Extensions (must, approved)

- [ ] ApiClient adds signUp, login, loginWithSocial, resendVerificationCode, resetPassword, and getLegalDoc methods
- [ ] Requests propagate x-device-id header consistently across endpoints
- [ ] Failures are cleanly mapped to typed ApiException with readable error messages

### REQ-023 — Mobile Sign Up and Login Behavior Wiring (must, approved)

- [ ] SignUpScreen validates full name, email format, and 8+ character password before API submission
- [ ] SignUpScreen displays dialog or screen with terms/privacy/cookie policy when respective links are tapped
- [ ] SignUpScreen and LoginScreen handle Google and Facebook authentication callbacks via ApiClient
- [ ] LoginScreen validates non-empty email and password, setting error state with inline feedback on failure
- [ ] Successful signup or login displays AppFeedback toast and navigates to the next flow step

### REQ-024 — Mobile Verification Code and Reset Password Behavior Wiring (must, approved)

- [ ] VerificationCodeScreen wire onResendCode calls ApiClient.resendVerificationCode and presents feedback message
- [ ] ResetPasswordScreen validates password matching and minimum length before calling ApiClient.resetPassword
- [ ] Successful password reset shows AppFeedback.resultDialog and completes navigation back to login

### REQ-025 — Storefront data storage, seed data and REST endpoints (must, approved)

- [ ] On first run the JSON store under data/ is created and, when empty, seeded with the 6 homepage cards exactly as designed (Regular Fit Black $ 1,690; Regular Fit V-Neck $ 1,290; Regular Fit Slogan $ 1,190; Regular Fit Polo $ 1,100 -52%; Regular Fit Black $ 1,690; Regular Fit V-Neck $ 1,290) and the categories Tshirts, Jeans, Shoes, Hoodie
- [ ] GET /api/store/items returns {data:[...]} and supports ?q= text search on regularFitSlogan and ?category= filtering
- [ ] GET /api/store/items/:id returns {data:item}, or 404 {error:message} for an unknown id
- [ ] POST /api/store/favorites/toggle with the x-device-id header adds or removes the favourite and GET /api/store/favorites lists only that device's favourites; a missing x-device-id answers 400
- [ ] Admin create/update/delete for items and categories under /api/admin/store/... answer 401 without a matching x-admin-token (or non-local caller when ADMIN_TOKEN is unset) and work when it matches
- [ ] isLocalAddress(ip) is unit-tested directly for 127.0.0.1, ::1, ::ffff:127.0.0.1 and a remote address
- [ ] Every new endpoint has a test that runs on a temporary data file

### REQ-026 — Admin pages for storefront items, categories and favourites (must, approved)

- [ ] Each of Items, Categories and Favourites has its own page reachable from the sidebar
- [ ] Items and Categories pages show a table with add, edit and delete in a form
- [ ] Deleting shows an inline Yes / Cancel confirmation inside the page and never calls window.confirm
- [ ] The Favourites page lists the favourites that devices made
- [ ] The admin token entered is kept in localStorage and sent as x-admin-token; the API base comes from VITE_API_URL with default http://localhost:3000
- [ ] Page tests run with vitest and a mocked fetch

### REQ-027 — Mobile Homepage behaviour (must, approved)

- [ ] ApiClient has one method per storefront endpoint, sends x-device-id on every request and converts failures to ApiException
- [ ] Homepage loads the cards from the API and shows the design (null list) while loading or on error, with an AppFeedback.error on error
- [ ] Typing in the search field and pressing search load matching cards; tapping All, Tshirts, Jeans, Shoes or Hoodie loads the matching cards
- [ ] The heart on a card toggles the favourite through the API and shows AppFeedback.success; a failure shows AppFeedback.error without crashing
- [ ] Tapping a card opens its details in a bottom sheet
- [ ] Saved, Cart, Account, Discover and button 24 each do something visible and never crash
- [ ] A widget test pumps HomepageScreen with a fake ApiClient returning 2 items and expects both titles, and checks one wired button

### REQ-028 — Password reset backend: hashed 4-digit codes, verification and reset token (must, approved)

- [ ] POST /api/auth/forgot-password {email} always answers 200 with the same message, whether or not the email exists, and sends a mail only when the account exists
- [ ] The 4-digit code is stored hashed only, expires after 10 minutes, and a new request replaces the previous code
- [ ] After 5 wrong attempts the code is invalidated and verification answers 429 or 400 even for the correct code
- [ ] POST /api/auth/verify-reset-code {email, code} returns a short-lived, single-use resetToken for a correct and unexpired code, and 400 otherwise
- [ ] POST /api/auth/reset-password {resetToken, newPassword} updates the password hash, consumes the token, and rejects reused, expired or unknown tokens with 400
- [ ] A weak new password (shorter than 8 characters) is rejected with 400 and the token is not consumed
- [ ] POST /api/auth/resend-code {email} sends a new code at most once every 60 seconds, answers 429 inside the window, and keeps the same non-revealing 200 response for unknown emails
- [ ] Logging in with the old password fails after a reset and logging in with the new password succeeds

### REQ-029 — Pluggable mail sender selected by MAIL_PROVIDER (must, approved)

- [ ] A MailSender interface exposes a send method taking to, subject, html and text
- [ ] MAIL_PROVIDER unset or "console" prints a framed block containing the recipient email, the CODE and the expiry to the server console, with no keys required
- [ ] MAIL_PROVIDER="smtp" sends through SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM
- [ ] MAIL_PROVIDER="resend" sends through the Resend HTTP API using RESEND_API_KEY and MAIL_FROM
- [ ] The reset e-mail is a simple branded HTML message with Arabic and English text containing the code and the expiry
- [ ] apps/backend/.env.example lists MAIL_PROVIDER, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM and RESEND_API_KEY with empty values
- [ ] Switching provider needs only an env change, and an unknown provider value falls back to console with a warning
- [ ] Tests for every endpoint inject a fake in-memory mail sender and assert on the captured code

### REQ-030 — Mobile password reset flow: Forgot Password, Verification Code, Reset Password (must, approved)

- [ ] ForgotPasswordScreen validates the email, calls forgot-password and opens VerificationCodeScreen passing the email as a route argument
- [ ] VerificationCodeScreen shows the received email, verifies the 4 digits through verify-reset-code and opens ResetPasswordScreen passing the resetToken
- [ ] The Resend code action calls resend-code and shows a message through say(context, en:, ar:), including the wait message when answered 429
- [ ] ResetPasswordScreen validates that both passwords match and are at least 8 characters, sends resetToken and newPassword, and then shows the Figma success state "Password Changed!"
- [ ] The Login button of the success state navigates to the Login route and clears the reset stack
- [ ] Wrong code, expired code and network errors show bilingual messages through say(context, en:, ar:)
- [ ] ApiClient exposes forgotPassword, verifyResetCode, resendCode and resetPassword with typed errors
- [ ] Widget tests cover every screen's success and failure paths with a fake ApiClient

### REQ-031 — Mobile ApiClient works on Flutter web and localized social sign-in notice (must, approved)

- [ ] The default ApiClient transport uses package:http (http: ^1.2.2 declared in pubspec.yaml) and no longer imports or uses dart:io HttpClient, so requests succeed on Flutter web, Android and iOS
- [ ] The ApiClient public API and the injectable transport used by tests remain unchanged and existing ApiClient tests still pass
- [ ] Any error thrown during a request (network, timeout, parsing or any other exception, not only ApiException) is converted into an ApiException, and a test verifies this conversion
- [ ] Tapping Google or Facebook sign-in on the sign-up and login screens shows an AppFeedback.info message via say(context, ...) instead of a hard-coded English string
- [ ] The Google message is en 'Signing in with Google is coming soon.' and ar 'تسجيل الدخول عبر جوجل سيتوفر قريباً.'; the Facebook message is the equivalent localized text for Facebook
- [ ] Widget tests for sign-up and login screens still pass after the change

### REQ-032 — Storefront item reviews API with rating summary and breakdown (must, approved)

- [ ] GET /api/store/items/:id/reviews returns reviews (newest first), count, average (rounded to one decimal, 0 when there are no reviews) and breakdown with keys 5,4,3,2,1 holding the number of reviews per rating
- [ ] The breakdown counts add up to count, and average equals the mean of all ratings
- [ ] POST /api/store/items/:id/reviews requires an integer rating from 1 to 5 and a non-empty comment of at most 500 characters, takes the author from the X-Device-Id header, and returns 201 with the created review
- [ ] Both routes return 404 for an unknown item and 400 for invalid input, and the reviews persist in the storefront JSON file

### REQ-033 — Mobile Product Details screen works from the API (must, approved)

- [ ] The screen loads the selected item through ApiClient, and the title, prices and image come from the API
- [ ] The star row uses RatingBarIndicator from flutter_rating_bar with the API average (4.5 shows a half star), read-only, in the Figma yellow with the Figma size
- [ ] The review count comes from the API, and tapping the Reviews arrow opens Reviews for the same item
- [ ] The heart toggles the favourite through the API, and loading and error states show localized messages via say(context, en:, ar:)

### REQ-034 — Mobile Reviews screen with real rating bars and write-a-review (must, approved)

- [ ] The big average number (for example 4.0) and the review count come from the reviews API, and the average is shown with RatingBarIndicator
- [ ] Each of the 5 bars for 5,4,3,2,1 stars is filled to breakdown[n] / count of its width, animated from 0 on load and on change, and is empty when count is 0
- [ ] The review list shows author, stars, comment and date from the API
- [ ] A write-review form uses RatingBar (1 to 5, no half stars) and a comment field; submitting calls POST, then refreshes the average, count and bars
- [ ] An empty rating or comment is rejected before sending
- [ ] Every user-facing message uses say(context, en:, ar:), and the Figma yellow stars, sizes and colours are unchanged

### REQ-035 — Homepage product card opens the real Product Details screen (must, approved)

- [ ] Tapping a product card on the Homepage calls Navigator.of(context).pushNamed with the existing product details route name from apps/mobile/lib/design/routes.dart and the tapped item's id as arguments
- [ ] The old details bottom sheet is removed from homepage_screen.dart and no bottom sheet opens when a card is tapped
- [ ] A widget test in apps/mobile/test/screens/homepage_screen_test.dart verifies that tapping a card navigates to the Product Details route with the item id as arguments
- [ ] All other Homepage behaviour (search, categories, favourites, loading and error states) is unchanged and its existing tests still pass

### REQ-036 — Product Details and Reviews screens render the Figma views from API data (must, approved)

- [ ] ProductDetailsScreen returns ProductDetailsView and sets regularFitSloganText, priceText, ratingText, countText, descriptionText and imageUrl from the result of ApiClient.getStoreItem, with no custom layout of its own
- [ ] ReviewsScreen returns ReviewsView and sets ratingText, countText and the review list and rating breakdown props from the result of ApiClient.getStoreReviews, with no custom layout of its own
- [ ] On ProductDetailsScreen, the heart toggle, add to cart and the reviews link still work as before
- [ ] On ReviewsScreen, the RatingBar review form still submits a review and refreshes the list and rating summary
- [ ] Both screens use the exact ApiClient method names that exist in api_client.dart
- [ ] Updated widget tests for both screens verify the view type, the text props and imageUrl, and the preserved behaviours using a fake ApiClient

### REQ-037 — Homepage category filtering and favourite hearts state (must, approved)

- [ ] HomepageScreen keeps the selected category index in state (default 0) and passes it to HomepageView as selectedChip
- [ ] Tapping a category chip calls onChipSelect, which updates the stored index and rebuilds the screen
- [ ] Index 0 (All) shows every product; any other index shows only the products whose category matches the category at that index
- [ ] HomepageScreen passes homepagesHearts to HomepageView as the list of indexes of the products that are currently favourites
- [ ] Tapping a heart toggles the favourite through the existing API call and updates homepagesHearts so the heart shows the new state
- [ ] Only apps/mobile/lib/screens/homepage_screen.dart and apps/mobile/test/screens/homepage_screen_test.dart change; no file in apps/mobile/lib/design is modified
- [ ] Widget tests in homepage_screen_test.dart cover category selection filtering, the All index, and heart state updates after a tap

### REQ-038 — Backend serves product pictures and every Homepage product has a working image (must, approved)

- [ ] GET /images/<file> returns 200 with an image content type for each homepage-image-*.png copied from apps/mobile/assets/figma into apps/backend/public/images
- [ ] Every seeded product the Homepage shows has an imageUrl of the form /images/<file>, and no two products share a picture
- [ ] Existing stored rows without a valid imageUrl are given a distinct /images/<file> value when the repository loads
- [ ] A request for a missing file under /images returns 404

### REQ-039 — Admin product form uploads a picture (must, approved)

- [ ] POST /api/admin/uploads with an admin token and a multipart image field saves the file in apps/backend/public/images and returns JSON { url: '/images/<name>' }
- [ ] The upload endpoint returns 401 or 403 without an admin token, 400 when no file is sent, and 400 for non-image files or files over the size limit
- [ ] The admin product form has a file input that uploads the chosen picture, shows a preview and saves the returned url as imageUrl when the product is saved
- [ ] An upload failure shows an inline error in the form and keeps the previous imageUrl

### REQ-040 — Mobile resolves relative image URLs against the API base URL (must, approved)

- [ ] An imageUrl starting with '/' is prefixed with the ApiClient base URL, with no double slash
- [ ] An absolute http(s) imageUrl is left unchanged, and an empty or null imageUrl stays empty
- [ ] Homepage cards and the Product Details screen load their pictures through the resolved URL
- [ ] No file in apps/mobile/lib/design is changed

### REQ-041 — Homepage empty category message (must, approved)

- [ ] When the selected category has no products, a centered message is shown: 'No products in this category yet' in English and 'لا توجد منتجات في هذا القسم بعد' in Arabic, through say(context, en:, ar:)
- [ ] The message disappears when a category with products is selected
- [ ] A widget test covers both the empty and non-empty cases

### REQ-042 — Mouse and trackpad drag scrolling on mobile web (should, approved)

- [ ] The MaterialApp scrollBehavior is a MaterialScrollBehavior whose dragDevices include touch, mouse, trackpad and stylus
- [ ] A widget test drags a horizontal list with PointerDeviceKind.mouse and the list scrolls

### REQ-043 — Authenticated admin image upload with a 10 MB limit and localized 413 error (must, approved)

- [ ] uploadImage in apps/admin/src/core/storeApi.js sends the same x-admin-token header as the other admin API calls when posting to /api/admin/uploads.
- [ ] A request to /api/admin/uploads without a valid admin token receives 401 Unauthorized, matching the other admin routes.
- [ ] The backend multer configuration rejects files larger than 10 MB with HTTP 413.
- [ ] The 413 response carries a stable error code and clear English and Arabic messages, and StoreItemsPage displays a localized error instead of a generic failure.
- [ ] Uploads at or below 10 MB continue to succeed and return the saved image URL.

### REQ-044 — Client-side image compression before admin upload (must, approved)

- [ ] Before uploading, StoreItemsPage shrinks any picture whose longest side exceeds 1600 px so that its longest side is exactly 1600 px while preserving aspect ratio.
- [ ] The compressed picture is exported as image/jpeg with quality 0.85 and sent in the same upload field as before.
- [ ] A picture whose longest side is already 1600 px or less is uploaded unchanged, preserving its original file name and MIME type.
- [ ] Compression completes before the FormData request is sent, and the returned URL is saved as imageUrl on the item form.

### REQ-045 — Resolve root-relative store item image URLs in the admin table and preview (must, approved)

- [ ] In StoreItemsPage, an imageUrl beginning with "/" is rendered with the API base URL in front in both the items table and the image preview.
- [ ] The API base URL is joined without duplicating or dropping slashes, and absolute http(s), data and blob URLs are left unchanged.
- [ ] The same URL resolution helper is used by the table image and the preview image.
- [ ] Tests cover a relative URL, an absolute URL and an already-joined URL.

### REQ-046 — Admin image upload uses the same admin token authentication as store item admin routes (must, approved)

- [ ] POST /api/admin/uploads with the correct x-admin-token and a valid image returns 201 with the uploaded image URL.
- [ ] POST /api/admin/uploads with a wrong or missing x-admin-token returns 401 Unauthorized.
- [ ] The upload route uses the same admin middleware, x-admin-token header and ADMIN_TOKEN value as the store item admin routes.
- [ ] uploadImage in apps/admin/src/core/storeApi.js sends x-admin-token exactly like the store item save call.
- [ ] Backend and admin tests cover the correct-token 201 case and the wrong-token 401 case.

### REQ-047 — Store item update persists and displays the uploaded picture (must, approved)

- [ ] After a successful picture upload, saving a store item sends the uploaded URL as imageUrl in the PUT /api/admin/store/items/:id request body.
- [ ] The store item admin update route, service and repository accept imageUrl and persist it, so a later GET /api/store/items returns the new imageUrl.
- [ ] The Store Items table displays the new picture immediately after a successful save without a page refresh.
- [ ] Automated backend and admin tests cover the sequence upload, save, then assert the store item has the new imageUrl.
- [ ] Existing store item update behaviour for slogan, price and category remains unchanged.

### REQ-048 — Unified Prisma-backed storefront product catalog (must, approved)

- [ ] Storefront item, category, favourite and review operations read and write only Prisma Product, Category, StoreReview and StoreFavorite records; no runtime path reads or writes apps/backend/data/storefront.json.
- [ ] Existing storefront item ids, titles, numeric prices, category names, image URLs, ratings and reviews are migrated without loss.
- [ ] Responses from GET /api/store/items, GET /api/store/items/:id, GET /api/store/categories and the storefront review endpoints keep the same field names and value types used by the mobile app.
- [ ] Admin product create, update and delete changes are immediately visible through the storefront endpoints because both use the same Prisma Product table.
- [ ] The existing backend storefront and catalog tests pass after the repository replacement.

### REQ-049 — One-time storefront JSON migration into Prisma (must, approved)

- [ ] An idempotent migration script upserts storefront categories, products, reviews and favourites from data/storefront.json into Prisma and can be rerun without duplicate records.
- [ ] The migration preserves Product ids and existing review and favourite itemId references, and maps the original display price, category name, image and regular-fit title into the Product record.
- [ ] The backend package exposes a command for the migration and reports inserted and updated record counts.
- [ ] After migration the storefront module does not import or open the JSON data file at runtime.

### REQ-050 — Single admin product page with no duplicate store-items tab (must, approved)

- [ ] The admin sidebar contains one catalog entry labelled المنتجات and no عناصر المتجر tab.
- [ ] The /store/items route redirects to /products and no longer renders the separate store items screen.
- [ ] The Products page supports create, edit and delete with picture upload, category selection and price, and saves the uploaded picture URL with the product.
- [ ] The Products page continues to use the existing product API and upload API without changing their contracts.
- [ ] Existing admin tests are updated for the removed tab and the added product form controls.

### REQ-051 — Homepage categories sourced from the categories API (must, approved)

- [ ] Homepage loads GET /api/categories and builds the category pills from the response, with index 0 always representing the localized All option.
- [ ] Category labels use nameAr in Arabic and nameEn in English, and no category names are hardcoded in Dart.
- [ ] Selecting a category pill filters the displayed products by that category and preserves the selected index.
- [ ] When a selected category has no products, the Homepage shows the existing localized empty-category message.
- [ ] Widget tests with custom category names verify the pills, selection and filtering behaviour.

### REQ-052 — LegalPolicy Prisma persistence without destructive db push (must, approved)

- [ ] apps/backend/prisma/schema.prisma defines a LegalPolicy model with id, slug, title, content and updatedAt fields.
- [ ] Running prisma db push no longer proposes dropping the LegalPolicy table.
- [ ] The legal document endpoints continue to return existing legal pages after the model is added and persist create, update and delete operations.
- [ ] Existing legal documents are retained when the legal module switches to LegalPolicy storage.
- [ ] Legal module tests and db tests verify the new persistence path.

### REQ-053 — Premium admin design system (must, approved)

- [ ] The admin app defines shared tokens for a deep navy and indigo dark theme and a clean light theme, including primary, surface, border, text and accent colours.
- [ ] All redesigned surfaces use glass panels with backdrop blur, soft borders, layered shadows and rounded-2xl cards.
- [ ] The accent palette uses one indigo-to-violet gradient, Cairo is the default font and lucide-react is the icon library.
- [ ] Redesigned pages consume shared design primitives instead of duplicating card, button, table, drawer and feedback styles.
- [ ] Both themes render consistently in RTL and LTR layouts.

### REQ-054 — Collapsible premium admin shell (must, approved)

- [ ] The sidebar collapses to an icon rail, expands again on demand, and marks the active route with a visible indicator.
- [ ] The top bar contains a search input, the theme toggle and the admin avatar.
- [ ] All existing admin routes remain reachable from the shell and the layout remains usable at desktop and tablet widths.
- [ ] The shell respects RTL ordering and keeps the same authentication and logout behaviour.
- [ ] Layout tests verify collapse, active-route and theme-toggle interaction.

### REQ-055 — Premium admin overview dashboard (must, approved)

- [ ] The admin landing route renders an Overview page with KPI cards for products, orders, users and revenue.
- [ ] KPI values animate with a count-up effect and include small sparklines; the page also shows a sales chart and an orders-by-status chart using recharts.
- [ ] Latest orders and low-stock products are listed with links or row actions consistent with the rest of the dashboard.
- [ ] Overview data is derived from the existing products, admin orders and admin users endpoints without adding a dashboard endpoint.
- [ ] Loading skeletons and empty states are shown for every data area.

### REQ-056 — Depth, motion and feedback across the admin dashboard (should, approved)

- [ ] Cards tilt slightly in 3D toward the pointer and reset smoothly when the pointer leaves.
- [ ] Page changes and list updates use framer-motion transitions that respect prefers-reduced-motion.
- [ ] Data areas show skeleton loaders while fetching and polished empty states when no records exist.
- [ ] Successful and failed actions show dismissible toasts without shifting the page layout.
- [ ] Motion and feedback primitives are shared across dashboard pages.

### REQ-057 — Premium admin tables, filters and drawer forms (must, approved)

- [ ] Redesigned tables use a sticky header, row hover styling, product thumbnails where applicable and status badges.
- [ ] List pages provide search, the required filters and pagination while preserving their existing API calls and page behaviour.
- [ ] Create and edit forms open in a side drawer and keep the existing validation rules and delete confirmations.
- [ ] Tables and drawers are keyboard accessible and reflect the active dark or light theme.
- [ ] Existing page tests continue to pass with the updated markup.

### REQ-058 — Animated premium admin login page (must, approved)

- [ ] The login page shows an animated 3D shape behind a glass login card with email, password, submit and theme-toggle controls.
- [ ] Admin-only login, token storage, 401 and 403 session clearing remain unchanged.
- [ ] The page is responsive, respects reduced-motion preferences and uses the shared design system.
- [ ] Login tests continue to pass without changes to the authentication contract.

### REQ-059 — Regression-safe admin test environment (must, approved)

- [ ] The admin test setup globally mocks ResizeObserver and matchMedia before rendering tests.
- [ ] All existing and new admin tests pass with recharts and framer-motion components mounted.
- [ ] The admin app still calls the same API endpoints with the same authentication behaviour after the redesign.
- [ ] No unhandled browser API errors are emitted during the test suite.

### REQ-060 — Selectable item sizes stored and served by the API (must, approved)

- [ ] A StoreItemSize record (itemId, title, sortOrder) is stored in Prisma and each seeded storefront item gets exactly the sizes S, M, L
- [ ] GET /api/store/items/:id/sizes returns { sizes: [{ id, itemId, title, sortOrder }] } ordered by sortOrder, and 404 with { error: 'NOT_FOUND', message } for an unknown item
- [ ] Admin create, update and delete size routes answer 401/403 without a valid x-admin-token (or non-local caller when ADMIN_TOKEN is unset) and 400 VALIDATION for an empty title
- [ ] Existing storefront endpoints keep their response shapes and their tests stay green

### REQ-061 — Admin page for item sizes (should, approved)

- [ ] A Sizes page at /store/sizes shows a table of sizes with item and title
- [ ] Add and edit work through a form and send x-admin-token
- [ ] Delete asks Yes / Cancel inline and never uses window.confirm
- [ ] Vitest tests with mocked fetch pass

### REQ-062 — Working Product Details and Reviews screens (must, approved)

- [ ] Product Details loads the sizes from the API and passes them as smalls (null while loading or on error, with an AppFeedback.error on error)
- [ ] Tapping a size keeps the chosen index in the screen state and passes it back to the view
- [ ] Heart toggles the favourite through the API with bilingual success/error feedback and the heart state shown
- [ ] The reviews line opens the Reviews screen for the item
- [ ] Add to Cart and both bell buttons show a bilingual coming-soon message with AppFeedback.info
- [ ] The Back callback is not passed
- [ ] Widget tests with a fake ApiClient cover the wired buttons and the sizes list showing two returned titles

### REQ-063 — Saved Items screens show only the device's real favourites (must, approved)

- [ ] SavedItemsScreen calls ApiClient.listStoreFavorites and renders only the returned items (id, regularFitSlogan, price, image). No demo or Figma sample products are ever shown or seeded.
- [ ] While favourites are loading, the screen shows nothing.
- [ ] If the loaded list is empty, SavedItemsEmptyView is shown.
- [ ] Tapping a card's heart calls toggleStoreFavorite with the item id, removes the item from the list, and shows an English toast through AppFeedback.
- [ ] If the last item is removed, the empty view is shown.
- [ ] Tapping a card calls Navigator.pushNamed with DesignRoutes.productDetails and the item id as the argument.
- [ ] The back arrow calls goBack(context, fallback: DesignRoutes.homepage) from lib/core/navigation.dart.
- [ ] The Home tab opens DesignRoutes.homepage.
- [ ] The Search, Cart, Account and bell buttons each show AppFeedback.info 'Coming soon'.
- [ ] SavedItemsEmptyScreen has the same back behaviour and Home tab, and shows 'Coming soon' for the Search, Cart, Account and bell buttons.
- [ ] No file under apps/mobile/lib/design/ is changed, and all texts are in English.

### REQ-064 — Homepage Saved tab opens Saved Items (must, approved)

- [ ] In HomepageScreen, onSaved calls Navigator.pushNamed(context, DesignRoutes.savedItems).
- [ ] A widget test taps the Saved tab and verifies that the Saved Items route opens.

### REQ-065 — Mobile Search and Recent Searches Management (must, approved)

- [ ] SearchScreen queries real products using ApiClient listStoreItems and filters locally without sample data
- [ ] Recent searches are persisted in SharedPreferences under 'recent_searches', newest first, max 6, no duplicates
- [ ] Empty search state displays recent searches with remove and clear-all controls
- [ ] Typing shows matching products opening product details, empty query results show No Results Found
- [ ] Bottom navigation and header buttons wire correctly with homepage fallback, Search tab, and Coming Soon toasts

### REQ-066 — Notifications screens show an empty state with working navigation (must, approved)

- [ ] NotificationsScreen renders Notifications3View with the text "You haven't gotten any notifications yet!" and never shows the Figma sample notifications such as "30% Special Discount" or "Top Up E-wallet"
- [ ] Notifications3Screen renders the same empty design as NotificationsScreen
- [ ] The back arrow calls goBack(context, fallback: DesignRoutes.homepage) from lib/core/navigation.dart
- [ ] The Home tab opens DesignRoutes.homepage using pushNamedAndRemoveUntil, the Search tab opens DesignRoutes.search and the Saved tab opens DesignRoutes.savedItems
- [ ] The Cart tab, the Account tab and the bell show AppFeedback.info with the text 'Coming soon'
- [ ] All texts are in English
- [ ] Widget tests in notifications_screen_test.dart and notifications3_screen_test.dart cover the empty state, back navigation, every tab and the Coming soon messages
- [ ] No file under lib/design/ and no Homepage, SavedItems, Search or Notifications2 screen or test is changed, and no task is added for Notifications2

### REQ-067 — Homepage filters bottom sheet with sort, price range and size, applied on the device (must, approved)

- [ ] Tapping the Homepage filter button (onButton24) opens FiltersScreen as a bottom sheet over the Homepage.
- [ ] The sheet shows Sort By (Relevance, Price: Low to High, Price: High to Low), a Price range slider, Size options and an Apply Filters button, all texts in English.
- [ ] The price range slider bounds are the lowest and highest prices parsed from the real loaded products; a price text such as '$ 1,190' is parsed to 1190.
- [ ] Size options come from ApiClient.listItemSizes for the loaded products, and selecting a size keeps only products that have that size.
- [ ] Tapping Apply Filters closes the sheet and the Homepage list shows the sorted and filtered products; tapping the X closes the sheet without changing the applied filters.
- [ ] Selected category and search text keep working together with the applied filters.
- [ ] StoreFilters.apply is unit tested for each sort, for min/max price, for size and for unparsable prices; no backend, endpoint, ApiClient or lib/design changes are made.

### REQ-068 — Backend device cart storage and REST endpoints (must, approved)

- [ ] A StoreCartItem Prisma model stores deviceId, itemId, quantity, size and createdAt, and is created without a destructive db push
- [ ] GET /api/store/cart returns the items of the device sent in the X-Device-Id header with item title, image, unit price, quantity and size, plus subtotal and total count
- [ ] POST /api/store/cart/items adds an item for the device; adding the same item and size again increases its quantity
- [ ] POST /api/store/cart/items returns 400 for a missing item, a quantity below 1 or a missing device id, and 404 for an unknown item
- [ ] PATCH /api/store/cart/items/:id sets the quantity (minimum 1) only for a row owned by the calling device and returns 404 otherwise
- [ ] DELETE /api/store/cart/items/:id removes only a row owned by the calling device
- [ ] One device never sees or changes the cart rows of another device
- [ ] No demo or seed cart rows are created on startup, migration or in tests outside the test setup
- [ ] GET /api/admin/store/carts is protected by the admin token and returns all cart rows with device id, item title, quantity, size and date; it returns 401 without the token
- [ ] Backend tests cover every cart endpoint, the device isolation and the admin list

### REQ-069 — Admin Store Carts page (should, approved)

- [ ] The route /store/carts shows a table of device id, item title, quantity, size and date
- [ ] A Store Carts link appears in the admin sidebar and opens the page
- [ ] The page shows loading, empty and error states and sends the admin token like the other store admin pages
- [ ] The admin API helper listStoreCarts is covered by a unit test and the page by a component test

### REQ-070 — Mobile ApiClient cart methods (must, approved)

- [ ] ApiClient exposes getCart, addToCart, updateCartQuantity and removeFromCart that send the device id header
- [ ] Relative image URLs of cart items are resolved against the API base URL
- [ ] Failures are wrapped in ApiException
- [ ] Unit tests cover each method with a mocked HTTP client

### REQ-071 — My Cart screen works from the cart API (must, approved)

- [ ] MyCartScreen loads the cart items from the API and passes them to the existing MyCartView without editing lib/design
- [ ] The sub-total and total are computed from the loaded items and shown on the screen
- [ ] When the cart is empty a localized empty state is shown
- [ ] The plus and minus buttons change the quantity through the API and update the totals; the quantity never goes below 1
- [ ] The trash button removes the item through the API and the list and totals update
- [ ] A failed request shows a localized error message and keeps the list consistent
- [ ] Widget tests cover loading, items with totals, the empty state, quantity change, removal and an error

### REQ-072 — Device address storage and REST endpoints (must, approved)

- [ ] A StoreAddress record stores deviceId, title, city, street, phone, latitude, longitude, isDefault and createdAt in Prisma/SQLite
- [ ] GET /api/store/addresses returns only the addresses of the device identified by the device header, default address first
- [ ] POST /api/store/addresses validates title, city, street and phone (non-empty) and optional latitude (-90..90) and longitude (-180..180), and returns 201 with the created address; invalid input returns 400
- [ ] PUT and DELETE /api/store/addresses/:id succeed only for the owning device; another device gets 404
- [ ] PATCH /api/store/addresses/:id/default makes that address the only default for the device
- [ ] A request without the device header returns 400
- [ ] GET /api/admin/store/addresses and DELETE /api/admin/store/addresses/:id require the admin token and return 401 without it
- [ ] No demo addresses are seeded; a new device gets an empty list

### REQ-073 — Admin Store Addresses page (should, approved)

- [ ] The sidebar has a Store Addresses link that opens /store/addresses
- [ ] The page shows a token field kept in localStorage and a table with device id, title, city, street, phone, default flag and date
- [ ] Loading, empty and error states are shown
- [ ] Deleting an address uses an inline Yes / Cancel confirmation and refreshes the table
- [ ] The storeApi helper sends the admin token header on both address calls

### REQ-074 — Mobile ApiClient address methods and map dependencies (must, approved)

- [ ] ApiClient exposes listAddresses, createAddress, updateAddress, deleteAddress and setDefaultAddress, each sending the device header
- [ ] Failed responses throw ApiException with a message
- [ ] pubspec.yaml declares flutter_map and latlong2
- [ ] Unit tests cover the success and error paths of every new method

### REQ-075 — Address and New Address screens work from the address API (must, approved)

- [ ] AddressScreen loads the device addresses from the API, shows the empty state when there are none, and lets the user choose the default address
- [ ] AddressScreen opens NewAddressScreen from its add button
- [ ] NewAddressScreen shows a flutter_map map, lets the user tap to set the location, validates the fields and saves through the API
- [ ] After a successful save the user returns to AddressScreen and the new address is listed
- [ ] API errors are shown as localized feedback in Arabic and English
- [ ] No demo addresses are shown and lib/design/ is not modified
- [ ] Widget tests cover loading, empty, list, save success and save error

## Tasks

| Id | Agent | Mode | Status | Title |
|---|---|---|---|---|
| TSK-001 | backend | BUILD | ✓ done | إعداد بيئة المشروع المشتركة وهيكل سيرفر Express |
| TSK-002 | database | BUILD | ✓ done | إعداد Prisma مع SQLite والاتصال التجريبي |
| TSK-003 | backend | BUILD | ✓ done | بناء خدمات ومسارات المصادقة والمستخدمين بـ JWT |
| TSK-004 | backend | BUILD | ✓ done | بناء خدمات ومسارات كتالوج المنتجات والأقسام |
| TSK-005 | backend | BUILD | ✓ done | بناء مسارات السلة والمفضلة والعناوين |
| TSK-006 | backend | BUILD | ✓ done | بناء نظام الطلبات والدفع التجريبي والتقييمات والإشعارات |
| TSK-007 | web | BUILD | ✓ done | تهيئة لوحة تحكم الأدمن React مع Tailwind وVitest |
| TSK-008 | web | BUILD | ✓ done | تطبيق إدارة الثيم الليلي والنهاري والمصادقة للوحة الأدمن |
| TSK-009 | web | BUILD | ✓ done | شاشات إدارة المنتجات والتصنيفات في لوحة الأدمن |
| TSK-010 | web | BUILD | ✓ done | شاشات إدارة الطلبات والمستخدمين والتقييمات |
| TSK-011 | mobile | BUILD | ✓ done | تهيئة مشروع Flutter مع Riverpod والتبعيات الأساسية |
| TSK-012 | mobile | BUILD | ✓ done | هيكلة الثيم الديناميكي وحفظه ودعم اللغات وRTL في Flutter |
| TSK-013 | web | BUILD | ✓ done | Centralize admin API error handling, session clearing on 401/403 and admin-only login |
| TSK-014 | web | BUILD | ✓ done | Add product form validation with inline field errors and wrap page fetches in try/catch |
| TSK-015 | backend | BUILD | ✓ done | Validate product price, stock and names on create/update routes and return 400 |
| TSK-016 | web | BUILD | ✓ done | Fix the senior review remarks (5) |
| TSK-017 | database | BUILD | ✓ done | Replace the in-memory Map store in db.ts with Prisma and SQLite while keeping the same db API |
| TSK-018 | backend | BUILD | ✓ done | Force CUSTOMER role on register and bootstrap the first admin from environment variables with dotenv |
| TSK-019 | web | BUILD | ✓ done | Fix the senior review remarks (2) |
| TSK-020 | backend | BUILD | ✓ done | Add admin-only PUT and DELETE category routes with 409 when products exist, plus tests |
| TSK-021 | backend | BUILD | ✓ done | Audit the admin app's API calls against backend routes and add the missing admin reviews list route |
| TSK-022 | web | BUILD | rejected | Figma sync: Onboarding, SignUp, Splash, Login +1 + tokens |
| TSK-023 | web | BUILD | rejected | Figma sync: Onboarding, SignUp, Splash, Login +1 + tokens |
| TSK-024 | web | BUILD | rejected | Figma sync: Onboarding, Splash + tokens |
| TSK-025 | web | BUILD | ✓ done | Figma sync: Onboarding, Splash + tokens |
| TSK-026 | web | BUILD | ✓ done | Figma sync: Onboarding, Splash + tokens |
| TSK-027 | mobile | BUILD | ✓ done | Add 5-second timer navigation to splash screen and widget tests |
| TSK-028 | backend | BUILD | rejected | Implement JSON file repository, local/token admin authorization, and onboarding endpoints |
| TSK-029 | web | BUILD | rejected | Create admin onboarding slides management page with inline confirmation and tests |
| TSK-030 | mobile | BUILD | rejected | Add http package dependency and implement mobile ApiClient with unit tests |
| TSK-031 | mobile | BUILD | rejected | Wire OnboardingScreen with ApiClient onGetStarted callback and widget tests |
| TSK-032 | web | BUILD | ✓ done | Figma sync: Onboarding |
| TSK-033 | web | BUILD | ✓ done | Figma sync: Onboarding, Splash |
| TSK-034 | web | BUILD | ✓ done | Figma sync: Onboarding |
| TSK-035 | web | BUILD | ✓ done | Figma sync: Login + tokens |
| TSK-036 | web | BUILD | ✓ done | Figma sync: Login |
| TSK-037 | web | BUILD | ✓ done | Figma sync: SignUp |
| TSK-038 | web | BUILD | ✓ done | Figma sync: ForgotPassword + tokens |
| TSK-039 | web | BUILD | ✓ done | Figma sync: VerificationCode + tokens |
| TSK-040 | web | BUILD | ✓ done | Figma sync: ResetPassword + tokens |
| TSK-041 | web | BUILD | rejected | Figma sync: ResetPassword |
| TSK-042 | web | BUILD | ✓ done | Figma sync: Onboarding, SignUp, Login, VerificationCode +1 + tokens |
| TSK-043 | web | BUILD | ✓ done | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 |
| TSK-044 | web | BUILD | rejected | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 |
| TSK-045 | web | BUILD | ✓ done | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 |
| TSK-046 | web | BUILD | rejected | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 + tokens |
| TSK-047 | web | BUILD | rejected | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 + tokens |
| TSK-048 | web | BUILD | rejected | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 + tokens |
| TSK-049 | web | BUILD | rejected | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 + tokens |
| TSK-050 | web | BUILD | rejected | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 + tokens |
| TSK-051 | web | BUILD | ✓ done | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 + tokens |
| TSK-052 | web | BUILD | ✓ done | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 |
| TSK-053 | web | BUILD | ✓ done | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 |
| TSK-054 | backend | BUILD | ✓ done | Implement legal policy repository, auth resend code, and social login endpoints |
| TSK-055 | web | BUILD | ✓ done | Create Admin legal documents management page with inline confirmation |
| TSK-056 | mobile | BUILD | ✓ done | Extend mobile ApiClient with auth methods, code resend, and policy endpoints |
| TSK-057 | mobile | BUILD | ✓ done | Wire SignUpScreen and LoginScreen with validation, ApiClient, and AppFeedback |
| TSK-058 | mobile | BUILD | ✓ done | Wire VerificationCodeScreen and ResetPasswordScreen with ApiClient and result dialogs |
| TSK-059 | web | BUILD | ✓ done | Figma sync: SignUp, Login, ForgotPassword, VerificationCode +1 |
| TSK-060 | web | BUILD | ✓ done | Figma sync: design tokens |
| TSK-061 | web | BUILD | rejected | Figma sync: Homepage + tokens |
| TSK-062 | web | BUILD | rejected | Figma sync: Homepage + tokens |
| TSK-063 | web | BUILD | rejected | Figma sync: Homepage + tokens |
| TSK-064 | web | BUILD | ✓ done | Figma sync: Homepage + tokens |
| TSK-065 | backend | BUILD | ✓ done | Add storefront JSON repository with seed data and service |
| TSK-066 | backend | BUILD | ✓ done | Add storefront public, device-favourite and admin endpoints with tests |
| TSK-067 | web | BUILD | ✓ done | Add admin store API helper and Store Items page |
| TSK-068 | web | BUILD | ✓ done | Add admin Store Categories and Store Favourites pages |
| TSK-069 | mobile | BUILD | ✓ done | Extend mobile ApiClient with storefront methods |
| TSK-070 | mobile | BUILD | ✓ done | Wire HomepageScreen to the API (cards, search, categories, favourites, details) |
| TSK-071 | web | BUILD | rejected | Figma sync: Homepage |
| TSK-072 | web | BUILD | ✓ done | Figma sync: Homepage |
| TSK-073 | database | BUILD | ✓ done | Add PasswordResetCode and PasswordResetToken models and db access |
| TSK-074 | backend | BUILD | ✓ done | Create the MailSender interface, console sender, reset template and provider factory |
| TSK-075 | backend | BUILD | ✓ done | Add SMTP and Resend senders and the .env.example variables |
| TSK-076 | backend | BUILD | ✓ done | Implement forgot-password, verify-reset-code, reset-password and resend-code with hashed expiring codes |
| TSK-077 | mobile | BUILD | ✓ done | Add forgotPassword, verifyResetCode, resendCode and resetPassword to the mobile ApiClient |
| TSK-078 | mobile | BUILD | ✓ done | Wire ForgotPasswordScreen and VerificationCodeScreen with email route arguments and resend |
| TSK-079 | mobile | BUILD | ✓ done | Wire ResetPasswordScreen with resetToken and the Password Changed success state |
| TSK-080 | mobile | BUILD | ✓ done | Replace the dart:io transport in ApiClient with package:http and wrap all errors in ApiException |
| TSK-081 | mobile | BUILD | ✓ done | Localize the social sign-in coming-soon messages on sign-up and login screens using say() and AppFeedback.info |
| TSK-082 | web | BUILD | ✓ done | Figma sync: ProductDetails, Reviews + tokens |
| TSK-083 | backend | BUILD | ✓ done | Add storefront reviews storage, summary with breakdown and the two review endpoints |
| TSK-084 | mobile | BUILD | ✓ done | Add flutter_rating_bar and the ApiClient review methods |
| TSK-085 | mobile | BUILD | ✓ done | Make Product Details load from the API with a RatingBarIndicator average |
| TSK-086 | mobile | BUILD | ✓ done | Make Reviews work with animated breakdown bars, API stats and a RatingBar review form |
| TSK-087 | mobile | BUILD | ✓ done | Open the real Product Details route from Homepage card taps and remove the details bottom sheet |
| TSK-088 | web | BUILD | ✓ done | Figma sync: ProductDetails, Reviews |
| TSK-089 | mobile | BUILD | ✓ done | Rewrite ProductDetailsScreen to return ProductDetailsView filled via its text props and imageUrl |
| TSK-090 | mobile | BUILD | ✓ done | Rewrite ReviewsScreen to return ReviewsView filled via its props, keeping the RatingBar review form |
| TSK-091 | web | BUILD | ✓ done | Figma sync: Homepage + tokens |
| TSK-092 | mobile | BUILD | ✓ done | Homepage: keep selected category index, filter products by it and pass favourite heart indexes |
| TSK-093 | backend | BUILD | ✓ done | Serve static pictures at /images and give every Homepage product a distinct imageUrl in the seed and existing rows |
| TSK-094 | backend | BUILD | ✓ done | Add the admin-only multer upload endpoint that saves pictures in public/images |
| TSK-095 | web | BUILD | ✓ done | Add picture upload to the admin product form and save the returned url as imageUrl |
| TSK-096 | mobile | BUILD | ✓ done | Resolve relative imageUrl values with the ApiClient base URL and use them on Homepage and Product Details |
| TSK-097 | mobile | BUILD | ✓ done | Show a centered localized message on Homepage when the chosen category has no products |
| TSK-098 | mobile | BUILD | ✓ done | Enable mouse, touch, trackpad and stylus drag scrolling through the MaterialApp scrollBehavior |
| TSK-099 | backend | BUILD | ✓ done | Enforce the 10 MB upload limit and return a localized 413 message |
| TSK-100 | web | BUILD | ✓ done | Send the admin token, compress pictures and resolve relative image URLs in Store Items |
| TSK-101 | backend | BUILD | ✓ done | Align upload route admin token authentication with the store item admin routes |
| TSK-102 | web | BUILD | ✓ done | Send the admin token header from uploadImage exactly like the store item save call |
| TSK-103 | backend | BUILD | ✓ done | Persist imageUrl in the store item admin update route, service and repository |
| TSK-104 | web | BUILD | ✓ done | Send imageUrl when saving a store item and refresh the table with the saved picture |
| TSK-105 | backend | BUILD | ✓ done | Add LegalPolicy model and one-time storefront catalog migration script |
| TSK-106 | backend | BUILD | ✓ done | Replace the storefront JSON repository with Prisma while preserving mobile response shapes |
| TSK-107 | backend | BUILD | ✓ done | Persist legal documents through the LegalPolicy Prisma model and retain existing content |
| TSK-108 | web | BUILD | ✓ done | Consolidate store items into the Products page and redirect /store/items to /products |
| TSK-109 | mobile | BUILD | ✓ done | Load Homepage category pills from the categories API and keep filtering by selected pill |
| TSK-110 | web | BUILD | ✓ done | Add premium admin dependencies, Cairo font, design tokens and global test browser mocks |
| TSK-111 | web | BUILD | ✓ done | Build shared glass, gradient, table, drawer, toast, skeleton and motion design primitives |
| TSK-112 | web | BUILD | ✓ done | Rebuild AdminLayout with collapsible sidebar, top search bar, theme toggle and avatar |
| TSK-113 | web | BUILD | ✓ done | Add the Overview dashboard with animated KPIs, sparklines, charts, latest orders and low-stock lists |
| TSK-114 | web | BUILD | ✓ done | Redesign Products and Categories pages with premium tables, image upload, filters, pagination and drawer forms |
| TSK-115 | web | BUILD | ✓ done | Redesign Orders, Users and Reviews pages with premium tables, status badges, filters, skeletons and empty states |
| TSK-116 | web | BUILD | ✓ done | Redesign the Login page with an animated 3D shape behind a glass login card |
| TSK-117 | web | BUILD | ✓ done | Redesign Legal, Store Categories and Store Favourites pages with the new admin design system |
| TSK-118 | backend | BUILD | ✓ done | Add StoreItemSize model, seed S/M/L sizes and the size endpoints with tests |
| TSK-119 | web | BUILD | ✓ done | Add the admin Store Sizes page with API helpers and tests |
| TSK-120 | mobile | BUILD | ✓ done | Add listItemSizes to the mobile ApiClient |
| TSK-121 | mobile | BUILD | ✓ done | Wire ProductDetailsScreen: sizes list, size selection, heart, reviews link, coming-soon buttons |
| TSK-122 | mobile | BUILD | ✓ done | Wire the ReviewsScreen bell with a bilingual coming-soon message |
| TSK-123 | web | BUILD | ✓ done | Figma sync: SavedItems, SavedItemsEmpty + tokens |
| TSK-124 | mobile | BUILD | ✓ done | Wire SavedItemsScreen and SavedItemsEmptyScreen to the real favourites API with navigation, toasts and tests |
| TSK-125 | mobile | BUILD | ✓ done | Wire the Homepage Saved tab to open the Saved Items route |
| TSK-126 | web | BUILD | ✓ done | Figma sync: Search + tokens |
| TSK-127 | mobile | BUILD | ✓ done | Implement SearchScreen with local SharedPreferences history, real product filtering and widget tests |
| TSK-128 | mobile | BUILD | ✓ done | Wire Search tab navigation across Homepage, Saved Items, and Saved Items Empty screens with tests |
| TSK-129 | web | BUILD | rejected | Figma sync: Notifications, Notifications2, Notifications3 + tokens |
| TSK-130 | web | BUILD | rejected | Figma sync: Notifications, Notifications2, Notifications3 + tokens |
| TSK-131 | web | BUILD | ✓ done | Figma sync: Notifications, Notifications2, Notifications3 + tokens |
| TSK-132 | mobile | BUILD | ✓ done | Show the empty Notifications design on NotificationsScreen and Notifications3Screen with back and tab navigation, plus widget tests |
| TSK-133 | web | BUILD | ✓ done | Figma sync: Filters + tokens |
| TSK-134 | mobile | BUILD | ✓ done | Add StoreFilters, build the Filters bottom sheet and apply it on the Homepage |
| TSK-135 | web | BUILD | rejected | Figma sync: MyCart + tokens |
| TSK-136 | web | BUILD | ✓ done | Figma sync: MyCart + tokens |
| TSK-137 | backend | BUILD | ✓ done | Add StoreCartItem model and the device cart module with admin list and tests |
| TSK-138 | web | BUILD | ✓ done | Add the admin Store Carts page, API helper and sidebar link |
| TSK-139 | mobile | BUILD | ✓ done | Add cart methods to the mobile ApiClient with tests |
| TSK-140 | mobile | BUILD | ✓ done | Wire MyCartScreen to the cart API with totals, empty state, quantity and remove |
| TSK-141 | web | BUILD | rejected | Figma sync: Checkout + tokens |
| TSK-142 | web | BUILD | ✓ done | Figma sync: Address, NewAddress + tokens |
| TSK-143 | backend | BUILD | ✓ done | Add the StoreAddress model and the addresses module with device and admin endpoints and tests |
| TSK-144 | web | BUILD | ✓ done | Add the admin Store Addresses page, API helper and sidebar link |
| TSK-145 | mobile | BUILD | ✓ done | Add address methods to the mobile ApiClient and the flutter_map and latlong2 dependencies |
| TSK-146 | mobile | BUILD | ✓ done | Wire AddressScreen and NewAddressScreen to the address API with a map picker |
| TSK-153 | web | BUILD | pending | Figma sync: MyOrdersOngoing, MyOrdersCompleted, MyOrdersOngoingEmpty, MyOrdersCompletedReview + tokens |
| TSK-154 | backend | BUILD | pending | Fix: 1 failing test in apps/backend/src/modules/storefront/storefront.service.test.ts |

## Quality gates

Required: git-diff, no-hallucinated-imports, architecture, no-missing-files, no-todos, security, requirements, dependencies, tests, lint
Max automatic repairs: 3 · Human approval: every-patch

## Security

- Network: allowlist (registry.npmjs.org, pub.dev, storage.googleapis.com)
- Allowed commands: git, npm, node, flutter, dart
- Never read: .env, .env.*, **/.env, **/.env.*, **/*.pem, **/*.key, **/*.p12, **/*.pfx, **/*.jks, **/*.keystore, **/key.properties, **/google-services.json, **/GoogleService-Info.plist, **/id_rsa*, **/*.mobileprovision
