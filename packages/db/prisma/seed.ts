import { PrismaClient, SensorType, ProjectType, ProjectStatus } from '@prisma/client'
import * as bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

function generateTimeSeries(opts: {
  sensorId: string
  metric: string
  unit: string
  baseValue: number
  peakValue: number
  peakAt: Date
  daysBeforePeak: number
  daysAfterPeak: number
  intervalMinutes: number
}) {
  const readings: { sensorId: string; metric: string; value: number; unit: string; recordedAt: Date }[] = []
  const totalMs = (opts.daysBeforePeak + opts.daysAfterPeak) * 24 * 60 * 60 * 1000
  const intervalMs = opts.intervalMinutes * 60 * 1000
  const start = new Date(opts.peakAt.getTime() - opts.daysBeforePeak * 24 * 60 * 60 * 1000)
  const steps = Math.floor(totalMs / intervalMs)

  for (let i = 0; i <= steps; i++) {
    const t = new Date(start.getTime() + i * intervalMs)
    const elapsed = (t.getTime() - start.getTime()) / totalMs
    // Simulate parabolic rise and fall
    const normalized = 1 - Math.pow(2 * elapsed - 1, 2)
    const value = opts.baseValue + normalized * (opts.peakValue - opts.baseValue) + (Math.random() - 0.5) * 0.3
    readings.push({
      sensorId: opts.sensorId,
      metric: opts.metric,
      unit: opts.unit,
      value: Math.round(value * 100) / 100,
      recordedAt: t,
    })
  }
  return readings
}

async function main() {
  console.log('🌱 Seeding database...')

  // ── Super Admin User ────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('admin123', 10)
  const admin = await prisma.user.upsert({
    where: { email: 'admin@rahat.io' },
    update: {},
    create: {
      name: 'Super Admin',
      email: 'admin@rahat.io',
      passwordHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  })
  console.log('✅ Super admin created:', admin.email)

  // Field worker user
  const fwHash = await bcrypt.hash('fieldworker123', 10)
  await prisma.user.upsert({
    where: { email: 'fieldworker@rahat.io' },
    update: {},
    create: {
      name: 'Field Worker One',
      email: 'fieldworker@rahat.io',
      passwordHash: fwHash,
      role: 'FIELD_WORKER',
      isActive: true,
    },
  })

  // ── Sensors ─────────────────────────────────────────────────────────────────
  const raptiSensor = await prisma.sensor.upsert({
    where: { id: 'rapti-gauge-001' },
    update: {},
    create: {
      id: 'rapti-gauge-001',
      name: 'Rapti Gauge Station',
      location: 'Deukhuri, Dang',
      type: SensorType.RIVER_GAUGE,
      description: 'Water level gauge on Rapti River near Deukhuri crossing',
      isActive: true,
    },
  })

  const heatSensor = await prisma.sensor.upsert({
    where: { id: 'dang-heat-001' },
    update: {},
    create: {
      id: 'dang-heat-001',
      name: 'Dang Heat Index Station',
      location: 'Ghorahi, Dang',
      type: SensorType.HEAT_INDEX,
      description: 'Heat index monitoring station for Dang Valley',
      isActive: true,
    },
  })

  const koshiSensor = await prisma.sensor.upsert({
    where: { id: 'koshi-gauge-001' },
    update: {},
    create: {
      id: 'koshi-gauge-001',
      name: 'Koshi Barrage Station',
      location: 'Chatara, Sunsari',
      type: SensorType.RIVER_GAUGE,
      description: 'Koshi River gauge near Chatara barrage',
      isActive: true,
    },
  })

  console.log('✅ Sensors created')

  // ── Sensor Readings ─────────────────────────────────────────────────────────
  const peakDate = new Date()
  peakDate.setDate(peakDate.getDate() + 2) // peak 2 days in the future for demo

  const raptiReadings = generateTimeSeries({
    sensorId: raptiSensor.id,
    metric: 'water_level_meters',
    unit: 'meters',
    baseValue: 5.0,
    peakValue: 9.2,
    peakAt: peakDate,
    daysBeforePeak: 4,
    daysAfterPeak: 3,
    intervalMinutes: 60,
  })

  const heatReadings = generateTimeSeries({
    sensorId: heatSensor.id,
    metric: 'heat_index_celsius',
    unit: '°C',
    baseValue: 30,
    peakValue: 47,
    peakAt: peakDate,
    daysBeforePeak: 4,
    daysAfterPeak: 3,
    intervalMinutes: 60,
  })

  const koshiReadings = generateTimeSeries({
    sensorId: koshiSensor.id,
    metric: 'water_level_meters',
    unit: 'meters',
    baseValue: 4.5,
    peakValue: 11.0,
    peakAt: peakDate,
    daysBeforePeak: 4,
    daysAfterPeak: 3,
    intervalMinutes: 60,
  })

  await prisma.sensorReading.createMany({
    data: [...raptiReadings, ...heatReadings, ...koshiReadings],
    skipDuplicates: true,
  })
  console.log('✅ Sensor readings seeded:', raptiReadings.length + heatReadings.length + koshiReadings.length, 'rows')

  // ── Sample Project ──────────────────────────────────────────────────────────
  const project = await prisma.project.upsert({
    where: { id: 'demo-project-001' },
    update: {},
    create: {
      id: 'demo-project-001',
      name: 'Rapti River Flood 2025',
      type: ProjectType.FLOOD,
      description: 'Anticipatory action program for communities along the Rapti River in Dang district ahead of the 2025 monsoon season.',
      status: ProjectStatus.DRAFT,
      coverageArea: 'Deukhuri Valley, Dang District',
      sensorId: raptiSensor.id,
    },
  })

  // Default phases
  await prisma.phase.upsert({
    where: { projectId_order: { projectId: project.id, order: 1 } },
    update: {},
    create: {
      projectId: project.id,
      name: 'Readiness',
      order: 1,
      status: 'PENDING',
      isTriggerPhase: false,
      triggerLogic: 'OR',
    },
  })
  await prisma.phase.upsert({
    where: { projectId_order: { projectId: project.id, order: 2 } },
    update: {},
    create: {
      projectId: project.id,
      name: 'Preparedness',
      order: 2,
      status: 'PENDING',
      isTriggerPhase: false,
      triggerLogic: 'OR',
    },
  })
  const activationPhase = await prisma.phase.upsert({
    where: { projectId_order: { projectId: project.id, order: 3 } },
    update: {},
    create: {
      projectId: project.id,
      name: 'Activation',
      order: 3,
      status: 'PENDING',
      isTriggerPhase: true,
      triggerLogic: 'OR',
    },
  })

  // Sample trigger
  await prisma.trigger.upsert({
    where: { id: 'demo-trigger-001' },
    update: {},
    create: {
      id: 'demo-trigger-001',
      projectId: project.id,
      phaseId: activationPhase.id,
      name: 'Rapti Flood Warning Level',
      sensorId: raptiSensor.id,
      metric: 'water_level_meters',
      operator: 'GTE',
      thresholdValue: 8.5,
      type: 'AUTOMATIC',
      status: 'ARMED',
    },
  })

  // Sample groups
  const groupA = await prisma.group.upsert({
    where: { name: 'Deukhuri Village A' },
    update: {},
    create: { name: 'Deukhuri Village A', description: 'Northern community near riverbank' },
  })
  const groupB = await prisma.group.upsert({
    where: { name: 'Deukhuri Village B' },
    update: {},
    create: { name: 'Deukhuri Village B', description: 'Southern community in flood plain' },
  })

  // Sample beneficiaries
  const beneficiaries = [
    { name: 'Ram Bahadur Thapa', phone: '9841000001', age: 45, address: 'Ward 3, Deukhuri', govtId: 'NID-001', groupId: groupA.id },
    { name: 'Sita Devi Chaudhary', phone: '9841000002', age: 38, address: 'Ward 3, Deukhuri', govtId: 'NID-002', groupId: groupA.id },
    { name: 'Hari Prasad Sharma', phone: '9841000003', age: 52, address: 'Ward 4, Deukhuri', govtId: 'NID-003', groupId: groupA.id },
    { name: 'Kamala Kumari BC', phone: '9841000004', age: 29, address: 'Ward 1, Deukhuri', govtId: 'NID-004', groupId: groupB.id },
    { name: 'Bishnu Prasad Oli', phone: '9841000005', age: 61, address: 'Ward 2, Deukhuri', govtId: 'NID-005', groupId: groupB.id },
  ]

  for (const b of beneficiaries) {
    await prisma.beneficiary.upsert({
      where: { govtId: b.govtId },
      update: {},
      create: { ...b, source: 'EXCEL_IMPORT' },
    })
  }

  // Assign groups to project
  for (const group of [groupA, groupB]) {
    await prisma.projectGroup.upsert({
      where: { projectId_groupId: { projectId: project.id, groupId: group.id } },
      update: {},
      create: { projectId: project.id, groupId: group.id, assignedBy: admin.id },
    })
    // Add each beneficiary to project
    const members = await prisma.beneficiary.findMany({ where: { groupId: group.id } })
    for (const m of members) {
      await prisma.projectBeneficiary.upsert({
        where: { projectId_beneficiaryId: { projectId: project.id, beneficiaryId: m.id } },
        update: {},
        create: { projectId: project.id, beneficiaryId: m.id, source: 'EXCEL_IMPORT' },
      })
    }
  }

  // Sample InKind
  await prisma.inKind.upsert({
    where: { id: 'demo-inkind-001' },
    update: {},
    create: {
      id: 'demo-inkind-001',
      projectId: project.id,
      name: 'Emergency Food Parcel',
      description: '7-day emergency food supply for a family of 4',
      type: 'PRE_DEFINED',
      quantityPerBeneficiary: 1,
      totalStock: 200,
      status: 'DRAFT',
    },
  })

  await prisma.inKind.upsert({
    where: { id: 'demo-inkind-002' },
    update: {},
    create: {
      id: 'demo-inkind-002',
      projectId: project.id,
      name: 'Walk-In Relief Kit',
      description: 'Basic relief kit for walk-in registrations',
      type: 'WALK_IN',
      quantityPerBeneficiary: 1,
      totalStock: 100,
      status: 'DRAFT',
    },
  })

  // Sample Vendor
  await prisma.vendor.upsert({
    where: { id: 'demo-vendor-001' },
    update: {},
    create: {
      id: 'demo-vendor-001',
      name: 'Deukhuri General Store',
      phone: '9841999001',
      address: 'Main Bazaar, Deukhuri',
      isActive: true,
    },
  })

  console.log('✅ Demo project, phases, triggers, groups, beneficiaries seeded')
  console.log('')
  console.log('─────────────────────────────────────')
  console.log('  Admin login: admin@rahat.io / admin123')
  console.log('─────────────────────────────────────')
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e)
    prisma.$disconnect()
    process.exit(1)
  })
