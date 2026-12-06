/**
 * Seed templates, pricing, coupons, an admin, a free demo user, and a sample CV.
 * Safe to run more than once: existing users are left alone, template
 * enabled flags are not reset.
 */
import bcrypt from 'bcrypt';
import { connectDb } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { CV } from '../src/models/CV.js';
import { Template } from '../src/models/Template.js';
import { Coupon } from '../src/models/Coupon.js';
import { Setting } from '../src/models/Setting.js';
import { TEMPLATE_META } from '../../shared/templates/render.js';
import { DEFAULT_PRICING } from '../../shared/pricing.js';
import { sampleDocument } from '../../shared/sampleCv.js';
import { completeness } from '../../shared/schema.js';

import { pathToFileURL } from 'url';

export async function seedDatabase() {

for (const [index, meta] of TEMPLATE_META.entries()) {
  await Template.updateOne(
    { key: meta.id },
    {
      $set: {
        name: meta.name,
        description: meta.description,
        supportsPhoto: meta.supportsPhoto,
        sort: index,
      },
      $setOnInsert: { key: meta.id, enabled: true },
    },
    { upsert: true },
  );
}

await Setting.updateOne(
  { key: 'pricing' },
  { $setOnInsert: { key: 'pricing', value: DEFAULT_PRICING } },
  { upsert: true },
);

const coupons = [
  { code: 'WELCOME20', percentOff: 20, maxUses: 1000, plans: [] },
  { code: 'LAUNCH50', percentOff: 50, maxUses: 100, plans: ['annual'] },
];
for (const coupon of coupons) {
  await Coupon.updateOne({ code: coupon.code }, { $setOnInsert: { ...coupon, active: true, usedCount: 0 } }, { upsert: true });
}

async function ensureUser({ email, password, name, role }) {
  const existing = await User.findOne({ email });
  if (existing) return existing;
  return User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role,
    emailVerified: true,
  });
}

const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@cvforge.local';
const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe!234';
const demoEmail = process.env.SEED_DEMO_EMAIL || 'demo@cvforge.local';
const demoPassword = process.env.SEED_DEMO_PASSWORD || 'DemoPass!234';

const admin = await ensureUser({ email: adminEmail, password: adminPassword, name: 'CVForge Admin', role: 'admin' });
const demo = await ensureUser({ email: demoEmail, password: demoPassword, name: 'Ama Mensah', role: 'user' });

async function ensureSample(user, title) {
  const found = await CV.findOne({ user: user._id, title });
  if (found) return found;
  const sample = sampleDocument();
  return CV.create({
    user: user._id,
    title,
    templateId: sample.templateId,
    theme: sample.theme,
    content: sample.content,
    sectionOrder: sample.sectionOrder,
    hiddenSections: [],
    completeness: completeness(sample.content).score,
  });
}

await ensureSample(admin, 'Sample — Ama Mensah');
await ensureSample(demo, 'Ama Mensah — Software Engineer');

console.log('Seed complete.');
if (process.env.NODE_ENV === 'production') {
  console.log(`Admin  ${adminEmail}`);
  console.log(`Demo   ${demoEmail}`);
} else {
  console.log(`Admin  ${adminEmail}  /  ${adminPassword}`);
  console.log(`Demo   ${demoEmail}  /  ${demoPassword}  (free plan, watermarked downloads)`);
}
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  await connectDb();
  await seedDatabase();
  process.exit(0);
}
