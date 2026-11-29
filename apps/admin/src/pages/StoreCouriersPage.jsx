import React, { useCallback, useEffect, useState } from 'react';
import { Truck } from 'lucide-react';
import { Badge, Button, ErrorText, FIELD_CLASS, Field, GlassCard, PageHeader } from '../design/ui';
import { useAdminToken } from '../core/adminToken';
import {
  courierLink,
  createStoreCourier,
  deleteStoreCourier,
  listStoreCouriers,
  setStoreCourierActive
} from '../core/storeApi';
import { AdminTokenCard } from './StoreCategoriesPage';

const LOAD_ERROR = 'تعذر تحميل المناديب، حاول مرة أخرى';
const ACTION_ERROR = 'تعذر إتمام العملية، حاول مرة أخرى';
const TOKEN_ERROR = 'رمز الأدمن غير صحيح أو مفقود';
const NAME_ERROR = 'يرجى إدخال اسم المندوب';
const PHONE_ERROR = 'رقم الهاتف غير صحيح';

function messageFor(error, fallback) {
  if (error?.status === 401 || error?.status === 403) return TOKEN_ERROR;
  if (error?.status === 400) return PHONE_ERROR;
  return fallback;
}

/** The delivery people: new orders go to the one who carries the fewest, and each has a link for their phone. */
export default function StoreCouriersPage() {
  const [token, setToken] = useAdminToken();
  const sentToken = token.trim();
  const [couriers, setCouriers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [removing, setRemoving] = useState('');
  const [copied, setCopied] = useState('');

  const reload = useCallback(() => {
    return listStoreCouriers({ token: sentToken })
      .then((next) => {
        setCouriers(next);
        setError('');
      })
      .catch((err) => {
        setCouriers([]);
        setError(messageFor(err, LOAD_ERROR));
      })
      .finally(() => setLoading(false));
  }, [sentToken]);

  useEffect(() => {
    setLoading(true);
    reload();
  }, [reload]);

  async function add(event) {
    event.preventDefault();
    if (!name.trim()) {
      setError(NAME_ERROR);
      return;
    }
    try {
      await createStoreCourier({ name: name.trim(), phone: phone.trim() }, { token: sentToken });
      setName('');
      setPhone('');
      await reload();
    } catch (err) {
      setError(messageFor(err, ACTION_ERROR));
    }
  }

  async function toggle(courier) {
    try {
      await setStoreCourierActive(courier.id, !courier.active, { token: sentToken });
      await reload();
    } catch (err) {
      setError(messageFor(err, ACTION_ERROR));
    }
  }

  async function remove(courier) {
    if (removing !== courier.id) {
      setRemoving(courier.id);
      return;
    }
    setRemoving('');
    try {
      await deleteStoreCourier(courier.id, { token: sentToken });
      await reload();
    } catch (err) {
      setError(messageFor(err, ACTION_ERROR));
    }
  }

  async function copy(courier) {
    try {
      await navigator.clipboard.writeText(courierLink(courier));
      setCopied(courier.id);
    } catch {
      setCopied('');
    }
  }

  return (
    <section aria-label="المناديب" className="space-y-6">
      <PageHeader
        title="المناديب"
        description="كل طلب جديد بيروح لحاله للمندوب الأقل طلبات. المندوب بيفتح رابطه الخاص على جواله وبيضغط الأزرار."
      />

      <AdminTokenCard id="store-couriers-token" value={token} onChange={setToken} />

      <GlassCard className="p-5">
        <form onSubmit={add} className="flex flex-col md:flex-row md:items-end gap-4">
          <Field id="courier-name" label="اسم المندوب" className="flex-1">
            <input id="courier-name" value={name} onChange={(event) => setName(event.target.value)} className={FIELD_CLASS} />
          </Field>
          <Field id="courier-phone" label="هاتف المندوب" className="flex-1">
            <input
              id="courier-phone"
              dir="ltr"
              placeholder="+970..."
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Button type="submit">إضافة مندوب</Button>
        </form>
      </GlassCard>

      <ErrorText>{error}</ErrorText>

      <GlassCard className="overflow-hidden">
        <div className="p-4 border-b border-border">
          <h3 className="font-bold text-base text-content">قائمة المناديب</h3>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-content-muted">جارٍ التحميل...</p>
        ) : couriers.length === 0 ? (
          <div className="p-8 text-center text-content-muted">
            <Truck aria-hidden="true" className="w-8 h-8 mx-auto mb-2" />
            <p className="font-semibold text-content">لا يوجد مناديب بعد</p>
            <p className="text-sm">أضف مندوباً، والطلبات الجديدة بتنتقل إله تلقائياً.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {couriers.map((courier) => (
              <li key={courier.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-content">{courier.name}</span>
                  <span className="text-sm text-content-muted" dir="ltr">
                    {courier.phone || '-'}
                  </span>
                  <Badge>{courier.active ? 'شغّال' : 'موقوف'}</Badge>
                  <Badge>{`طلبات حالية: ${courier.ongoing}`}</Badge>
                </div>
                <input
                  readOnly
                  dir="ltr"
                  aria-label={`رابط ${courier.name}`}
                  value={courierLink(courier)}
                  onFocus={(event) => event.target.select()}
                  className={FIELD_CLASS}
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" onClick={() => copy(courier)}>
                    {copied === courier.id ? 'تم النسخ' : `نسخ رابط ${courier.name}`}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => toggle(courier)}>
                    {courier.active ? `إيقاف ${courier.name}` : `تشغيل ${courier.name}`}
                  </Button>
                  <Button type="button" variant="danger" onClick={() => remove(courier)}>
                    {removing === courier.id ? `تأكيد حذف ${courier.name}` : `حذف ${courier.name}`}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </section>
  );
}
