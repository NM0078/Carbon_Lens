import { sqliteTable, text, integer, real, primaryKey, index } from 'drizzle-orm/sqlite-core'
// แยกข้อมูลตามบัญชี คีย์องค์กรและไซต์สร้างจากชื่อที่ปรับช่องว่างแล้ว + เจ้าของ
export const organizations = sqliteTable('organizations', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  name: text('name').notNull(),
})
export const sites = sqliteTable('facilities', {
  id: text('id').primaryKey(),
  org: text('org')
    .notNull()
    .references(() => organizations.id),
  name: text('name').notNull(),
})
// เก็บทีละรุ่น ห้ามแก้ผลหรือค่า EF ในแถวเดิม
export const reports = sqliteTable(
  'reports',
  {
    id: text('id').notNull(),
    rev: integer('rev').notNull(),
    owner: text('owner').notNull(),
    site: text('site')
      .notNull()
      .references(() => sites.id),
    created: text('created').notNull(),
    process: text('process').notNull(),
    profile: text('profile').notNull(),
    demo: integer('demo').notNull(),
    version: text('version').notNull(),
    total: real('total'),
    count: integer('count').notNull(),
    snapshot: text('snapshot').notNull(),
  },
  (t) => [primaryKey({ columns: [t.id, t.rev] }), index('owner_records').on(t.owner, t.created)],
)
export const evidence = sqliteTable(
  'evidence',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    report: text('report').notNull(),
    entry: text('entry').notNull(),
    file: text('file').notNull(),
    bytes: integer('bytes').notNull(),
    mime: text('mime').notNull(),
    hash: text('hash').notNull(),
    created: text('created').notNull(),
  },
  (t) => [index('proof').on(t.owner, t.report)],
)
export const plans = sqliteTable('plans', {
  report: text('report').primaryKey(),
  owner: text('owner').notNull(),
  data: text('data').notNull(),
  updated: text('updated').notNull(),
})
export const privacy = sqliteTable('privacy_log', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  version: text('version').notNull(),
  purpose: text('purpose').notNull(),
  choice: integer('choice').notNull(),
  created: text('created').notNull(),
})
export const audit = sqliteTable('events', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  report: text('report').notNull(),
  event: text('event').notNull(),
  created: text('created').notNull(),
})

// Seller inventory remains closed to web writes. The signed-in app can only read reviewed offers.
import {uniqueIndex, foreignKey, check} from 'drizzle-orm/sqlite-core'
import {sql} from 'drizzle-orm'
export const projects=sqliteTable('credit_projects',{
 id:text('id').primaryKey(), reg:text('reg').notNull(),standard:text('standard').notNull(),title:text('title').notNull(),
 type:text('type').notNull(),provinces:text('provinces').notNull(),state:text('state').notNull(),method:text('method'),
 registered:text('registered').notNull(),developer:text('developer').notNull(),url:text('url').notNull(),checked:text('checked').notNull()
},t=>[uniqueIndex('registration').on(t.standard,t.reg)])
export const areas=sqliteTable('credit_areas',{
 project:text('project').notNull().references(()=>projects.id),code:text('code').notNull(),level:text('level').notNull(),
 name:text('name').notNull(),rai:real('rai'),source:text('source').notNull()
},t=>[primaryKey({columns:[t.project,t.code]})])
export const rounds=sqliteTable('credit_rounds',{
 project:text('project').notNull().references(()=>projects.id),seq:integer('seq').notNull(),start:text('start').notNull(),
 end:text('end').notNull(),approved:text('approved').notNull(),requested:integer('requested').notNull(),
 certified:integer('certified'),proof:text('proof')
},t=>[primaryKey({columns:[t.project,t.seq]}),index('round_by_date').on(t.approved),check('proof_pair',sql`(certified is null)=(proof is null)`)])
export const lots=sqliteTable('credit_lots',{
 id:text('id').primaryKey(),project:text('project').notNull(),seq:integer('seq').notNull(),series:text('series').notNull(),
 first_no:integer('first_no').notNull(),last_no:integer('last_no').notNull(),vintage:integer('vintage').notNull(),
 balance:integer('balance').notNull(),status:text('status').notNull(),verified_at:text('verified_at').notNull(),registry_ref:text('registry_ref').notNull()
},t=>[foreignKey({columns:[t.project,t.seq],foreignColumns:[rounds.project,rounds.seq]}),uniqueIndex('series_start').on(t.series,t.first_no),check('stock',sql`first_no>0 and last_no>=first_no and balance between 0 and last_no-first_no+1`)])
export const offers=sqliteTable('credit_offers',{
 lot:text('lot').primaryKey().references(()=>lots.id),seller:text('seller').notNull(),units:integer('units').notNull(),
 satang:integer('satang').notNull(),confirmed_at:text('confirmed_at').notNull(),expires_at:text('expires_at').notNull(),
 evidence:text('evidence').notNull(),reviewed_by:text('reviewed_by').notNull(),enabled:integer('enabled').notNull()
},t=>[check('price_quantity',sql`units>0 and satang>0 and confirmed_at<expires_at`)])
export const profiles=sqliteTable('cl_accounts',{
 id:text('id').primaryKey(), email:text('email').notNull(), name:text('name').notNull(),created:text('created').notNull(),
 verified:text('verified'), challenge:text('challenge'), sent:integer('sent'),
})
export const members=sqliteTable('cl_members',{
 id:text('id').primaryKey(),owner:text('owner').notNull(),email:text('email').notNull(),role:text('role').notNull(),
 digest:text('digest'),expires:integer('expires').notNull(),actor:text('actor'),joined:text('joined')
},t=>[uniqueIndex('team_email').on(t.owner,t.email),uniqueIndex('team_actor').on(t.owner,t.actor),check('allowed_role',sql`role in ('editor','viewer')`)])
