import { describe, expect, it } from 'vitest';
import {
  computeKpis,
  dailySeries,
  dayKey,
  formatCurrency,
  latestOrders,
  lowStockProducts,
  ordersByStatus,
  salesByDay,
  totalRevenue
} from './dashboard';

const NOW = new Date(2026, 10, 1, 15, 0, 0);
const daysAgo = (n, hour = 10) => new Date(2026, 10, 1 - n, hour, 0, 0).toISOString();

const orders = [
  { id: 'o1', status: 'DELIVERED', totalAmount: '100.50', createdAt: daysAgo(0) },
  { id: 'o2', status: 'PENDING', totalAmount: 50, createdAt: daysAgo(1) },
  { id: 'o3', status: 'CANCELLED', totalAmount: 999, createdAt: daysAgo(1) },
  { id: 'o4', status: 'SHIPPED', totalAmount: '20', createdAt: daysAgo(10) },
  { id: 'o5', status: 'WEIRD', totalAmount: 'x' }
];

describe('dashboard numbers', () => {
  it('counts revenue without cancelled orders or bad amounts', () => {
    expect(totalRevenue(orders)).toBeCloseTo(170.5);
    expect(totalRevenue([])).toBe(0);
    expect(totalRevenue(undefined)).toBe(0);
  });

  it('buckets records per day for the last N days, oldest first', () => {
    const series = dailySeries(orders, { days: 3, now: NOW });
    expect(series.map((bucket) => bucket.key)).toEqual([
      dayKey(new Date(2026, 9, 30)),
      dayKey(new Date(2026, 9, 31)),
      dayKey(new Date(2026, 10, 1))
    ]);
    expect(series.map((bucket) => bucket.value)).toEqual([0, 2, 1]);
  });

  it('builds daily sales without cancelled orders', () => {
    const sales = salesByDay(orders, { days: 2, now: NOW });
    expect(sales.map((day) => day.total)).toEqual([50, 100.5]);
    expect(typeof sales[0].label).toBe('string');
  });

  it('counts orders per status in a fixed order (unknown status counts as pending)', () => {
    expect(ordersByStatus(orders)).toEqual([
      { status: 'PENDING', count: 2 },
      { status: 'PROCESSING', count: 0 },
      { status: 'SHIPPED', count: 1 },
      { status: 'DELIVERED', count: 1 },
      { status: 'CANCELLED', count: 1 }
    ]);
  });

  it('computes KPI values with 7-day trends', () => {
    const kpis = computeKpis(
      {
        products: [{ id: 'p1', createdAt: daysAgo(0) }, { id: 'p2' }],
        orders,
        users: [{ id: 'u1', createdAt: daysAgo(6) }]
      },
      { now: NOW }
    );
    expect(kpis.products.value).toBe(2);
    expect(kpis.orders.value).toBe(5);
    expect(kpis.users.value).toBe(1);
    expect(kpis.revenue.value).toBeCloseTo(170.5);
    expect(kpis.users.trend).toHaveLength(7);
    expect(kpis.users.trend[0]).toBe(1);
    expect(kpis.revenue.trend.at(-1)).toBeCloseTo(100.5);
    expect(kpis.revenue.trend.at(-2)).toBe(50);
  });

  it('lists the newest orders first and undated ones last', () => {
    expect(latestOrders(orders, 3).map((order) => order.id)).toEqual(['o1', 'o2', 'o3']);
    expect(latestOrders(orders).at(-1).id).toBe('o5');
  });

  it('lists low-stock products, lowest first', () => {
    const products = [
      { id: 'a', stock: 12 },
      { id: 'b', stock: 3 },
      { id: 'c', stock: 0 },
      { id: 'd', stock: 5 }
    ];
    expect(lowStockProducts(products).map((product) => product.id)).toEqual(['c', 'b', 'd']);
    expect(lowStockProducts(products, { threshold: 2 }).map((product) => product.id)).toEqual(['c']);
  });

  it('ignores empty entries in the lists', () => {
    expect(totalRevenue([null, { status: 'PENDING', totalAmount: 5 }])).toBe(5);
    expect(lowStockProducts([null, { id: 'a', stock: 1 }]).map((product) => product.id)).toEqual(['a']);
    expect(salesByDay([null], { days: 2, now: NOW }).map((day) => day.total)).toEqual([0, 0]);
    expect(ordersByStatus([null]).find((entry) => entry.status === 'PENDING').count).toBe(1);
  });

  it('formats money in riyals', () => {
    expect(formatCurrency(1234.5)).toBe('1,234.50 ر.س');
    expect(formatCurrency('bad')).toBe('0.00 ر.س');
  });
});
