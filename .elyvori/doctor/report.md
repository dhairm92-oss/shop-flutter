# طبيب المشروع

**بده انتباه** · الدرجة **92/100** · quick · 20s

## الفحوصات

| | |
|---|---|
| TypeScript (backend) | passed |
| Flutter analyze (mobile) | passed · 32 |

## الأسباب بترتيب الإصلاح

### 1. 1 × unused_import (analyzer) in 1 file
*متوسط* · analyze · reaches 67 files

- `apps/mobile/lib/screens/account_page.dart:4` Unused import: '../design/feedback.dart'

### 2. 23 × unused_element (analyzer) in 23 files
*متوسط* · analyze · reaches 62 files

- `apps/mobile/test/design/product_details_view_test.dart:53` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/reviews_view_test.dart:53` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/address_view_test.dart:85` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/my_cart_view_test.dart:85` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/notifications3_view_test.dart:85` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/notifications_view_test.dart:85` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/saved_items_empty_view_test.dart:85` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/saved_items_view_test.dart:85` The declaration '_fill' isn't referenced
- `apps/mobile/test/design/homepage_view_test.dart:133` The declaration 'field' isn't referenced
- `apps/mobile/test/design/forgot_password_view_test.dart:138` The declaration 'field' isn't referenced
- … +13

### 3. 1 × unnecessary_non_null_assertion (analyzer) in 1 file
*متوسط* · analyze · reaches 62 files

- `apps/mobile/lib/screens/product_details_screen.dart:204` The '!' will have no effect because the receiver can't be null

### 4. 1 × unused_shown_name (analyzer) in 1 file
*متوسط* · analyze · reaches 62 files

- `apps/mobile/lib/screens/my_cart_screen.dart:12` The name comingSoon is shown, but isn't used

### 5. 1 × unused_element_parameter (analyzer) in 1 file
*متوسط* · analyze

- `apps/mobile/test/screens/product_details_screen_test.dart:32` A value for optional parameter 'favorites' isn't ever given

### 6. 2 × deprecated_member_use (analyzer) in 1 file
*قليل* · analyze · reaches 63 files

- `apps/mobile/lib/design/screens/track_order_view.dart:140` 'withOpacity' is deprecated and shouldn't be used. Use .withValues() to avoid precision loss
- `apps/mobile/lib/design/screens/track_order_view.dart:300` 'value' is deprecated and shouldn't be used. Use component accessors like .r or .g, or toARGB32 for an explicit conversion

### 7. 2 × unnecessary_import (analyzer) in 2 files
*قليل* · analyze

- `apps/mobile/test/screens/reset_password_screen_test.dart:1` The import of 'dart:async' is unnecessary because all of the used elements are also provided by the import of 'package:flutter_test/flutter_test.dart'
- `apps/mobile/test/screens/search_screen_test.dart:2` The import of 'package:flutter/services.dart' is unnecessary because all of the used elements are also provided by the import of 'package:flutter/material.dart'

### 8. 1 × prefer_const_constructors (analyzer) in 1 file
*قليل* · analyze

- `apps/mobile/test/screens/account_screen_test.dart:18` Use 'const' with the constructor to improve performance

