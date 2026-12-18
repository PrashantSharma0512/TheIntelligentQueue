"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedDatabase = seedDatabase;
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
async function seedDatabase(client = prisma) {
    // Clean existing operational data in dependency order
    await client.queueEvent.deleteMany();
    await client.visitStep.deleteMany();
    await client.visit.deleteMany();
    await client.resource.deleteMany();
    await client.testType.deleteMany();
    // 1. 10 Diagnostic Test & Consultation Types (matching operational snapshot)
    const testTypesData = [
        { code: 'BLOOD', name: 'Blood Panel & Phlebotomy', avgDurationMin: 10, resourceKind: client_1.ResourceKind.STATION },
        { code: 'URINE', name: 'Urinalysis', avgDurationMin: 8, resourceKind: client_1.ResourceKind.STATION },
        { code: 'XRAY', name: 'Digital X-Ray', avgDurationMin: 15, resourceKind: client_1.ResourceKind.STATION },
        { code: 'US', name: 'Ultrasound Scan', avgDurationMin: 20, resourceKind: client_1.ResourceKind.STATION },
        { code: 'ECG', name: '12-Lead ECG', avgDurationMin: 12, resourceKind: client_1.ResourceKind.STATION },
        { code: 'ECHO', name: 'Echocardiogram', avgDurationMin: 25, resourceKind: client_1.ResourceKind.STATION },
        { code: 'CT', name: 'CT Scan', avgDurationMin: 25, resourceKind: client_1.ResourceKind.STATION },
        { code: 'MRI', name: 'MRI Scan', avgDurationMin: 35, resourceKind: client_1.ResourceKind.STATION },
        { code: 'CONSULT_GEN', name: 'General Physician Consultation', avgDurationMin: 15, resourceKind: client_1.ResourceKind.DOCTOR },
        { code: 'CONSULT_SPEC', name: 'Specialist Consultation', avgDurationMin: 20, resourceKind: client_1.ResourceKind.DOCTOR },
    ];
    const testTypes = {};
    for (const tt of testTypesData) {
        const created = await client.testType.create({ data: tt });
        testTypes[created.code] = created;
    }
    // 2. 8 Diagnostic Stations + 12 Doctors (matching operational snapshot)
    const stationsData = [
        { code: 'ST-LAB-1', name: 'Phlebotomy Bay 1', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['BLOOD', 'URINE'], shiftLabel: '08:00 - 16:00' },
        { code: 'ST-LAB-2', name: 'Phlebotomy Bay 2', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['BLOOD', 'URINE'], shiftLabel: '08:00 - 20:00' },
        { code: 'ST-XRAY-1', name: 'X-Ray Suite A', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['XRAY'], shiftLabel: '08:00 - 20:00' },
        { code: 'ST-US-1', name: 'Ultrasound Room 1', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['US'], shiftLabel: '08:00 - 16:00' },
        { code: 'ST-US-2', name: 'Ultrasound Room 2', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['US'], shiftLabel: '10:00 - 20:00' },
        { code: 'ST-CARD-1', name: 'Cardiac Diagnostics (ECG/Echo)', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['ECG', 'ECHO'], shiftLabel: '08:00 - 18:00' },
        { code: 'ST-CT-1', name: 'CT Imaging Bay', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['CT'], shiftLabel: '08:00 - 20:00' },
        { code: 'ST-MRI-1', name: 'MRI Suite', kind: client_1.ResourceKind.STATION, supportedTestCodes: ['MRI'], shiftLabel: '08:00 - 20:00' },
    ];
    const doctorsData = [
        { code: 'DR-01', name: 'Dr. Ananya Rao (GP)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_GEN'], shiftLabel: '08:00 - 14:00' },
        { code: 'DR-02', name: 'Dr. Vikram Mehta (GP)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_GEN'], shiftLabel: '08:00 - 14:00' },
        { code: 'DR-03', name: 'Dr. Priya Nair (GP)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_GEN'], shiftLabel: '08:00 - 16:00' },
        { code: 'DR-04', name: 'Dr. Rohan Kapoor (GP)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_GEN'], shiftLabel: '12:00 - 20:00' },
        { code: 'DR-05', name: 'Dr. Meera Iyer (GP)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_GEN'], shiftLabel: '12:00 - 20:00' },
        { code: 'DR-06', name: 'Dr. Arjun Verma (GP)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_GEN'], shiftLabel: '14:00 - 20:00' },
        { code: 'DR-07', name: 'Dr. Sneha Kulkarni (Cardiology)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_SPEC', 'CONSULT_GEN'], shiftLabel: '08:00 - 16:00' },
        { code: 'DR-08', name: 'Dr. Kabir Sharma (Internal Med)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_SPEC', 'CONSULT_GEN'], shiftLabel: '08:00 - 16:00' },
        { code: 'DR-09', name: 'Dr. Divya Menon (Radiology)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_SPEC'], shiftLabel: '09:00 - 17:00' },
        { code: 'DR-10', name: 'Dr. Siddharth Joshi (Neurology)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_SPEC'], shiftLabel: '10:00 - 18:00' },
        { code: 'DR-11', name: 'Dr. Neha Gupta (Endocrinology)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_SPEC'], shiftLabel: '12:00 - 20:00' },
        { code: 'DR-12', name: 'Dr. Aditya Bose (Pulmonology)', kind: client_1.ResourceKind.DOCTOR, supportedTestCodes: ['CONSULT_SPEC'], shiftLabel: '12:00 - 20:00' },
    ];
    const resources = {};
    for (const res of [...stationsData, ...doctorsData]) {
        const created = await client.resource.create({ data: res });
        resources[created.code] = created.id;
    }
    // 3. Seed realistic morning fictional patients
    const now = new Date();
    const minsAgo = (m) => new Date(now.getTime() - m * 60_000);
    const minsFromNow = (m) => new Date(now.getTime() + m * 60_000);
    // Patient 1: In-progress Blood Test (Appointment)
    const v1 = await client.visit.create({
        data: {
            tokenNumber: 'A-101',
            patientName: 'Aarav Sharma',
            patientAge: 42,
            visitType: client_1.VisitType.APPOINTMENT,
            urgency: client_1.UrgencyLevel.ROUTINE,
            status: client_1.VisitStatus.IN_PROGRESS,
            scheduledAt: minsAgo(15),
            arrivedAt: minsAgo(20),
        },
    });
    await client.visitStep.create({
        data: {
            visitId: v1.id,
            testTypeId: testTypes['BLOOD'].id,
            stepOrder: 1,
            assignedResourceId: resources['ST-LAB-1'],
            status: client_1.StepStatus.IN_PROGRESS,
            readyAt: minsAgo(20),
            startedAt: minsAgo(5),
        },
    });
    await client.resource.update({
        where: { id: resources['ST-LAB-1'] },
        data: { status: client_1.ResourceStatus.BUSY },
    });
    // Patient 2: Multi-step patient (Blood Test DONE -> Ultrasound READY -> Specialist Consult BLOCKED)
    const v2 = await client.visit.create({
        data: {
            tokenNumber: 'A-102',
            patientName: 'Kavita Deshmukh',
            patientAge: 34,
            visitType: client_1.VisitType.APPOINTMENT,
            urgency: client_1.UrgencyLevel.ROUTINE,
            status: client_1.VisitStatus.IN_PROGRESS,
            scheduledAt: minsAgo(40),
            arrivedAt: minsAgo(45),
            notes: 'Requires Blood + Ultrasound before Specialist Consult',
        },
    });
    const v2Step1 = await client.visitStep.create({
        data: {
            visitId: v2.id,
            testTypeId: testTypes['BLOOD'].id,
            stepOrder: 1,
            assignedResourceId: resources['ST-LAB-2'],
            status: client_1.StepStatus.COMPLETED,
            readyAt: minsAgo(45),
            startedAt: minsAgo(35),
            completedAt: minsAgo(24),
        },
    });
    const v2Step2 = await client.visitStep.create({
        data: {
            visitId: v2.id,
            testTypeId: testTypes['US'].id,
            stepOrder: 2,
            status: client_1.StepStatus.READY,
            readyAt: minsAgo(24),
        },
    });
    await client.visitStep.create({
        data: {
            visitId: v2.id,
            testTypeId: testTypes['CONSULT_SPEC'].id,
            stepOrder: 3,
            dependsOnStepIds: [v2Step1.id, v2Step2.id],
            status: client_1.StepStatus.BLOCKED,
        },
    });
    // Patient 3: Long-waiting walk-in (75 min wait — tests anti-starvation fairness)
    const v3 = await client.visit.create({
        data: {
            tokenNumber: 'W-201',
            patientName: 'Ramesh Patel',
            patientAge: 58,
            visitType: client_1.VisitType.WALK_IN,
            urgency: client_1.UrgencyLevel.ROUTINE,
            status: client_1.VisitStatus.WAITING,
            arrivedAt: minsAgo(75),
            notes: 'Walk-in waiting 75m — fairness aging boost active',
        },
    });
    await client.visitStep.create({
        data: {
            visitId: v3.id,
            testTypeId: testTypes['US'].id,
            stepOrder: 1,
            status: client_1.StepStatus.READY,
            readyAt: minsAgo(75),
        },
    });
    // Patient 4: Staff-marked Urgent Walk-in
    const v4 = await client.visit.create({
        data: {
            tokenNumber: 'U-001',
            patientName: 'Meenakshi Sundaram',
            patientAge: 67,
            visitType: client_1.VisitType.WALK_IN,
            urgency: client_1.UrgencyLevel.URGENT,
            status: client_1.VisitStatus.WAITING,
            arrivedAt: minsAgo(10),
            notes: 'Marked URGENT by triage nurse — chest discomfort',
        },
    });
    const v4Step1 = await client.visitStep.create({
        data: {
            visitId: v4.id,
            testTypeId: testTypes['ECG'].id,
            stepOrder: 1,
            status: client_1.StepStatus.READY,
            readyAt: minsAgo(10),
        },
    });
    await client.visitStep.create({
        data: {
            visitId: v4.id,
            testTypeId: testTypes['CONSULT_SPEC'].id,
            stepOrder: 2,
            dependsOnStepIds: [v4Step1.id],
            status: client_1.StepStatus.BLOCKED,
        },
    });
    // Patient 5: Early arrival (appointment in 95 mins)
    const v5 = await client.visit.create({
        data: {
            tokenNumber: 'A-103',
            patientName: 'Zoya Khan',
            patientAge: 29,
            visitType: client_1.VisitType.APPOINTMENT,
            urgency: client_1.UrgencyLevel.ROUTINE,
            status: client_1.VisitStatus.WAITING,
            scheduledAt: minsFromNow(95),
            arrivedAt: minsAgo(5),
            notes: 'Arrived 95m early for 10:00 AM slot',
        },
    });
    await client.visitStep.create({
        data: {
            visitId: v5.id,
            testTypeId: testTypes['XRAY'].id,
            stepOrder: 1,
            status: client_1.StepStatus.READY,
            readyAt: minsAgo(5),
        },
    });
    // Additional realistic waiting patients across tests
    const additionalPatients = [
        { token: 'A-104', name: 'Suresh Nair', age: 51, type: client_1.VisitType.APPOINTMENT, sched: minsAgo(5), arrived: minsAgo(12), test: 'CONSULT_GEN' },
        { token: 'A-105', name: 'Anjali Verma', age: 38, type: client_1.VisitType.APPOINTMENT, sched: minsFromNow(5), arrived: minsAgo(8), test: 'CONSULT_GEN' },
        { token: 'W-202', name: 'Deepak Malhotra', age: 45, type: client_1.VisitType.WALK_IN, sched: null, arrived: minsAgo(32), test: 'BLOOD' },
        { token: 'W-203', name: 'Pooja Reddy', age: 27, type: client_1.VisitType.WALK_IN, sched: null, arrived: minsAgo(25), test: 'XRAY' },
        { token: 'A-106', name: 'Harish Tiwari', age: 62, type: client_1.VisitType.APPOINTMENT, sched: minsAgo(2), arrived: minsAgo(18), test: 'CT' },
        { token: 'W-204', name: 'Nandini Rao', age: 31, type: client_1.VisitType.WALK_IN, sched: null, arrived: minsAgo(48), test: 'US' },
        { token: 'A-107', name: 'Farhan Siddiqui', age: 49, type: client_1.VisitType.APPOINTMENT, sched: minsFromNow(10), arrived: minsAgo(6), test: 'ECHO' },
        { token: 'W-205', name: 'Lakshmi Iyer', age: 54, type: client_1.VisitType.WALK_IN, sched: null, arrived: minsAgo(19), test: 'MRI' },
    ];
    for (const p of additionalPatients) {
        const visit = await client.visit.create({
            data: {
                tokenNumber: p.token,
                patientName: p.name,
                patientAge: p.age,
                visitType: p.type,
                urgency: client_1.UrgencyLevel.ROUTINE,
                status: client_1.VisitStatus.WAITING,
                scheduledAt: p.sched,
                arrivedAt: p.arrived,
            },
        });
        await client.visitStep.create({
            data: {
                visitId: visit.id,
                testTypeId: testTypes[p.test].id,
                stepOrder: 1,
                status: client_1.StepStatus.READY,
                readyAt: p.arrived,
            },
        });
    }
    // Completed visit for analytics baseline
    const vDone = await client.visit.create({
        data: {
            tokenNumber: 'A-100',
            patientName: 'Rajeshwari Menon',
            patientAge: 44,
            visitType: client_1.VisitType.APPOINTMENT,
            urgency: client_1.UrgencyLevel.ROUTINE,
            status: client_1.VisitStatus.COMPLETED,
            scheduledAt: minsAgo(70),
            arrivedAt: minsAgo(75),
            completedAt: minsAgo(45),
        },
    });
    await client.visitStep.create({
        data: {
            visitId: vDone.id,
            testTypeId: testTypes['BLOOD'].id,
            stepOrder: 1,
            assignedResourceId: resources['ST-LAB-2'],
            status: client_1.StepStatus.COMPLETED,
            readyAt: minsAgo(75),
            startedAt: minsAgo(56),
            completedAt: minsAgo(45),
        },
    });
    await client.queueEvent.create({
        data: {
            eventType: 'SYSTEM_SEED',
            message: 'Initialized diagnostic centre with 12 doctors, 8 diagnostic stations, 10 test types, and morning patient snapshot.',
        },
    });
    console.log('Seed completed successfully.');
}
if (require.main === module) {
    seedDatabase()
        .catch((e) => {
        console.error('Seed failed:', e);
        process.exit(1);
    })
        .finally(async () => {
        await prisma.$disconnect();
    });
}
