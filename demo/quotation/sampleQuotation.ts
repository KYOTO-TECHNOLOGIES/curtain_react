import type { QuotationDetail, Surface } from '../../src/api/quotations.ts';
import { calculateQuotationTotals, calculateSurfacePricing } from '../../src/lib/quotationPricing.ts';

const charges = [
  { id: 1, name: 'Motorized track & fitting', kind: 'motorized' as const, unit: 'm' as const, price: '25' },
  { id: 2, name: 'Manual track & fitting', kind: 'manual' as const, unit: 'm' as const, price: '10' },
  { id: 3, name: 'Alexa smart hub', kind: 'alexa' as const, unit: 'flat' as const, price: '120' },
  { id: 4, name: 'Upholstered pelmet', kind: 'pelmet' as const, unit: 'm' as const, price: '65' },
  { id: 5, name: 'Stainless brackets', kind: 'other' as const, unit: 'flat' as const, price: '40' },
  { id: 6, name: 'Matching tiebacks', kind: 'other' as const, unit: 'flat' as const, price: '60' },
  { id: 7, name: 'Installation supplement', kind: 'other' as const, unit: 'flat' as const, price: '35' },
];

function surface(id: number, name: string, width: number, height: number, rate: string,
  fabrics: { code: string; name: string }[], selected: number[], motor?: { name: string; price: string; quantity: number },
): Surface {
  const item: Surface = {
    id, surface_name: name, surface_type: id === 2 ? 'sliding_door' : 'wall_to_wall_track',
    work_type: 1, work_type_name: 'Curtains', width_cm: width, height_cm: height,
    calculated_area_m2: (width * height / 10000).toFixed(4), opening_direction: 'two_way', sort_order: id - 1,
    special_requirements: id === 1 ? 'Ceiling mounted; centre opening. Double layer: blackout + sheer.'
      : id === 3 ? 'Full blackout lining; concealed power connection.' : 'Ceiling mounted; centre opening.',
    spec: {
      fabric_type: 1, fabric_type_name: 'Made-to-measure', model: 1,
      model_name: id === 3 ? 'Pinch pleat' : 'Wave heading', catalog_item: id,
      catalog_item_name: id === 3 ? 'Premium blackout' : id === 1 ? 'Linen-look blackout & sheer' : 'Soft-touch curtain',
      fabric_code: fabrics[0].code, fabrics, unit_price_per_m2: rate,
      motor_control_type: motor ? 'motorized' : 'manual', motor_type: motor ? 1 : null,
      motor_type_name: motor?.name, motor_price_per_unit: motor?.price || '0',
      motor_quantity: motor?.quantity || 1, motor_pricing_unit: 'unit', selected_charge_ids: selected,
      charge_lines: selected.filter((id) => id === 5 || id === 6).map((id) => ({ id, quantity: 2 })),
      smart_integration: selected.includes(3), alexa_quantity: selected.includes(3) ? 1 : 0,
      alexa_unit_price: '120', pelmet_enabled: selected.includes(4), pelmet_width_cm: selected.includes(4) ? width : 0,
      pelmet_price_per_metre: '65', addon_label: '', addon_amount: '0',
    },
  };
  const pricing = calculateSurfacePricing(item.spec, width, height, 'm2', charges);
  Object.assign(item.spec, {
    fabric_total: pricing.fabric.toFixed(2), motor_charge_total: pricing.motor.toFixed(2),
    manual_control_total: pricing.control.toFixed(2), alexa_total: pricing.alexa.toFixed(2),
    pelmet_total: pricing.pelmet.toFixed(2), addon_amount: pricing.addons.toFixed(2),
    charge_lines: pricing.lines, line_item_total: pricing.total.toFixed(2),
  });
  return item;
}

const areas = [
  { id: 1, area_type: 'Living room', display_name: 'Living Room', sort_order: 0, surfaces: [
    surface(1, 'Panoramic window', 520, 300, '75', [
      { code: 'MH-LN-102', name: 'Warm beige blackout' }, { code: 'MH-SH-031', name: 'Ivory sheer' },
    ], [1, 3, 4, 5], { name: 'Somfy RTS motor', price: '350', quantity: 2 }),
    surface(2, 'Balcony sliding door', 240, 280, '55', [{ code: 'MH-SH-044', name: 'Natural sheer' }], [2, 4]),
  ] },
  { id: 2, area_type: 'Bedroom', display_name: 'Master Bedroom', sort_order: 1, surfaces: [
    surface(3, 'Bedroom feature window', 360, 290, '85', [{ code: 'MH-BO-210', name: 'Sandstone blackout' }],
      [1, 3, 4, 6], { name: 'Somfy quiet motor', price: '450', quantity: 1 }),
  ] },
  { id: 3, area_type: 'Bedroom', display_name: 'Guest Bedroom', sort_order: 2, surfaces: [
    surface(4, 'Guest room window', 220, 280, '60', [{ code: 'MH-CT-118', name: 'Soft grey curtain' }], [2, 7]),
  ] },
].map((area) => ({
  ...area,
  subtotal: (area.surfaces.reduce((sum, item) => sum + Math.round(Number(item.spec.line_item_total) * 100), 0) / 100).toFixed(2),
}));
const totals = calculateQuotationTotals(areas.reduce((sum, area) => sum + Number(area.subtotal), 0), 10);

// Fictional customer and project. Importing this fixture never calls the API.
export const sampleQuotation: QuotationDetail = {
  id: 'QT-DEMO-2026', customer: 0, customer_name: 'Sara Ahmed (Demo)',
  customer_company_name: 'Palm Residence — sample project',
  customer_phone: '+971 50 000 0000', customer_email: 'sara@example.test',
  customer_address: 'Villa 24, Palm Residence\nDubai, United Arab Emirates',
  appointment_id: 'APT-DEMO-024', status: 'draft', quote_type: 'b2c', work_type: 1, work_type_name: 'Curtains',
  issued_date: '2026-12-25', created_at: '2026-12-25T09:00:00Z', valid_until: '2027-01-24',
  prepared_by_name: 'Muster Hub Design Team', discount_percentage: '10',
  show_price_breakdown: true, subtotal: totals.subtotal.toFixed(2), discount_amount: totals.discountAmount.toFixed(2),
  vat: totals.vat.toFixed(2), total: totals.total.toFixed(2), areas,
};
