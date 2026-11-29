import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { motion } from 'framer-motion';
import { Package } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';

describe('admin test setup', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('provides ResizeObserver and matchMedia', () => {
    expect(typeof ResizeObserver).toBe('function');
    const observer = new ResizeObserver(() => {});
    expect(() => observer.observe(document.body)).not.toThrow();
    observer.disconnect();

    const query = window.matchMedia('(prefers-color-scheme: dark)');
    expect(query.matches).toBe(false);
    expect(query.media).toBe('(prefers-color-scheme: dark)');
    expect(() => query.addEventListener('change', () => {})).not.toThrow();
  });

  it('mounts recharts, framer-motion and lucide icons without browser API errors', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <div style={{ width: 400, height: 200 }}>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} data-testid="motion">
          <Package aria-label="منتج" />
        </motion.div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={[{ day: 1, sales: 3 }, { day: 2, sales: 5 }]}>
            <Line dataKey="sales" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
    expect(screen.getByTestId('motion')).toBeInTheDocument();
    expect(screen.getByLabelText('منتج')).toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
  });
});
