/**
 * The courier's own page, opened from a personal link (/api/courier?t=<token>) on the courier's phone.
 * One big button per order moves it forward: picked up, on the way, delivered. The customer is told
 * about each step by the server. No build step and no libraries: plain HTML served by the backend.
 */
export const COURIER_PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Elyvori — المندوب</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, "Segoe UI", Tahoma, sans-serif; background: #f4f4f5; color: #18181b; }
  header { background: #18181b; color: #fff; padding: 18px 16px; }
  header h1 { margin: 0; font-size: 20px; }
  header p { margin: 4px 0 0; font-size: 14px; opacity: .75; }
  main { padding: 14px; max-width: 520px; margin: 0 auto; }
  .card { background: #fff; border-radius: 14px; padding: 16px; margin-bottom: 14px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  .row { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 8px; font-size: 15px; }
  .label { color: #71717a; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; background: #e4e4e7; font-size: 13px; }
  button { width: 100%; padding: 16px; font-size: 18px; border: 0; border-radius: 12px; background: #16a34a; color: #fff; margin-top: 8px; }
  button.confirm { background: #dc2626; }
  button:disabled { opacity: .5; }
  .map { display: block; text-align: center; padding: 12px; margin-top: 8px; border-radius: 12px; background: #e0f2fe; color: #075985; text-decoration: none; font-size: 16px; }
  .note { text-align: center; color: #71717a; padding: 40px 10px; }
  .error { background: #fee2e2; color: #991b1b; padding: 12px; border-radius: 10px; margin-bottom: 12px; text-align: center; }
</style>
</head>
<body>
<header><h1 id="who">Elyvori</h1><p id="sub">طلباتك الحالية</p><p id="gps"></p></header>
<main>
  <div id="error" class="error" hidden></div>
  <div id="list"></div>
</main>
<script>
(function () {
  var token = new URLSearchParams(location.search).get('t') || '';
  var STATUS = { PLACED: 'جديد', PACKING: 'قيد التجهيز', PICKED: 'تم الاستلام', IN_TRANSIT: 'في الطريق' };
  var NEXT = {
    PLACED: ['PICKED', 'استلمت الطلب'],
    PACKING: ['PICKED', 'استلمت الطلب'],
    PICKED: ['IN_TRANSIT', 'انطلقت بالتوصيل'],
    IN_TRANSIT: ['DELIVERED', 'سلّمت الطلب']
  };
  var PAY = { cash: 'كاش عند التسليم', card: 'بطاقة', pay: 'دفع إلكتروني' };
  var list = document.getElementById('list');
  var errorBox = document.getElementById('error');
  var armed = '';

  function show(message) {
    errorBox.textContent = message || '';
    errorBox.hidden = !message;
  }

  function api(path, options) {
    options = options || {};
    options.headers = Object.assign({ 'x-courier-token': token, 'Content-Type': 'application/json' }, options.headers || {});
    return fetch('/api/courier' + path, options).then(function (res) {
      return res.json().then(function (json) {
        if (!res.ok) throw new Error(json.error || 'خطأ');
        return json.data;
      });
    });
  }

  function line(label, value) {
    var row = document.createElement('div');
    row.className = 'row';
    var a = document.createElement('span');
    a.className = 'label';
    a.textContent = label;
    var b = document.createElement('span');
    b.textContent = value;
    row.appendChild(a);
    row.appendChild(b);
    return row;
  }

  function card(order) {
    var el = document.createElement('div');
    el.className = 'card';
    var badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = STATUS[order.status] || order.status;
    el.appendChild(badge);
    el.appendChild(line('العنوان', order.address || 'بدون عنوان'));
    el.appendChild(line('المنتجات', order.titles.join('، ')));
    el.appendChild(line('الدفع', PAY[order.paymentMethod] || order.paymentMethod));
    el.appendChild(line('المبلغ', '$ ' + order.total));
    if (typeof order.destLat === 'number' && typeof order.destLng === 'number') {
      var link = document.createElement('a');
      link.className = 'map';
      link.textContent = 'افتح العنوان على الخريطة';
      link.target = '_blank';
      link.rel = 'noopener';
      link.href = 'https://www.google.com/maps/dir/?api=1&destination=' + order.destLat + ',' + order.destLng;
      el.appendChild(link);
    }
    var step = NEXT[order.status];
    if (step) {
      var button = document.createElement('button');
      var final = step[0] === 'DELIVERED';
      var sure = armed === order.id;
      button.textContent = final && sure ? 'اضغط مرة ثانية للتأكيد' : step[1];
      if (final && sure) button.className = 'confirm';
      button.onclick = function () {
        if (final && armed !== order.id) {
          armed = order.id;
          render(lastOrders);
          return;
        }
        button.disabled = true;
        armed = '';
        api('/orders/' + encodeURIComponent(order.id) + '/status', {
          method: 'POST',
          body: JSON.stringify({ status: step[0] })
        }).then(refresh).catch(function (err) { show(err.message); button.disabled = false; });
      };
      el.appendChild(button);
    }
    return el;
  }

  // The phone's position goes to the server every few seconds while the courier carries orders,
  // so the customer sees the courier moving on the map. It stops when there are no orders.
  var gpsNote = document.getElementById('gps');
  var watchId = null;
  var lastSent = 0;
  function startGps() {
    if (watchId !== null) return;
    if (!navigator.geolocation) { gpsNote.textContent = 'هاد الجهاز ما بدعم تحديد الموقع'; return; }
    watchId = navigator.geolocation.watchPosition(function (pos) {
      var now = Date.now();
      if (now - lastSent < 8000) return;
      lastSent = now;
      api('/location', {
        method: 'POST',
        body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude })
      }).then(function () { gpsNote.textContent = 'موقعك شغّال: الزبون بيشوفك على الخريطة'; })
        .catch(function () {});
    }, function () {
      gpsNote.textContent = 'فعّل الموقع (GPS) ليشوفك الزبون على الخريطة';
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  function stopGps() {
    if (watchId === null) return;
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
    gpsNote.textContent = '';
  }

  var lastOrders = [];
  function render(orders) {
    lastOrders = orders;
    if (orders.length > 0) startGps(); else stopGps();
    list.textContent = '';
    if (orders.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'note';
      empty.textContent = 'ما في طلبات عليك هلقيت. بتظهر هون لحالها.';
      list.appendChild(empty);
      return;
    }
    orders.forEach(function (order) { list.appendChild(card(order)); });
  }

  function refresh() {
    return api('/orders').then(function (data) {
      document.getElementById('who').textContent = 'أهلاً ' + data.name;
      show('');
      render(data.orders);
    }).catch(function (err) { show(err.message); });
  }

  if (!token) { show('الرابط ناقص. اطلب رابطك من المتجر.'); return; }
  refresh();
  setInterval(refresh, 10000);
})();
</script>
</body>
</html>`;
