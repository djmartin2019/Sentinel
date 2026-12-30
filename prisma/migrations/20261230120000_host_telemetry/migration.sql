-- AlterTable
ALTER TABLE "Incident" ADD COLUMN     "hostContext" JSONB;

-- CreateTable
CREATE TABLE "HostSample" (
    "hostId" TEXT NOT NULL,
    "sampledAt" TIMESTAMP(3) NOT NULL,
    "cpuPct" DOUBLE PRECISION NOT NULL,
    "cpuStealPct" DOUBLE PRECISION NOT NULL,
    "cpuIowaitPct" DOUBLE PRECISION NOT NULL,
    "corePcts" DOUBLE PRECISION[],
    "load1" DOUBLE PRECISION NOT NULL,
    "memUsedPct" DOUBLE PRECISION NOT NULL,
    "memTotalBytes" DOUBLE PRECISION NOT NULL,
    "swapUsedPct" DOUBLE PRECISION NOT NULL,
    "diskUsedPct" DOUBLE PRECISION NOT NULL,
    "diskUsedBytes" DOUBLE PRECISION NOT NULL,
    "diskReadBps" DOUBLE PRECISION NOT NULL,
    "diskWriteBps" DOUBLE PRECISION NOT NULL,
    "netRxBps" DOUBLE PRECISION,
    "netTxBps" DOUBLE PRECISION,
    "psiCpuPct" DOUBLE PRECISION,
    "psiMemPct" DOUBLE PRECISION,
    "psiIoPct" DOUBLE PRECISION,
    "uptimeSec" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "HostSample_pkey" PRIMARY KEY ("hostId","sampledAt")
);

-- CreateTable
CREATE TABLE "HostSample5m" (
    "hostId" TEXT NOT NULL,
    "bucketStart" TIMESTAMP(3) NOT NULL,
    "samples" INTEGER NOT NULL,
    "cpuAvg" DOUBLE PRECISION NOT NULL,
    "cpuMax" DOUBLE PRECISION NOT NULL,
    "stealAvg" DOUBLE PRECISION NOT NULL,
    "stealMax" DOUBLE PRECISION NOT NULL,
    "memAvg" DOUBLE PRECISION NOT NULL,
    "memMax" DOUBLE PRECISION NOT NULL,
    "diskUsedPct" DOUBLE PRECISION NOT NULL,
    "diskUsedBytes" DOUBLE PRECISION NOT NULL,
    "psiCpuAvg" DOUBLE PRECISION,
    "psiCpuMax" DOUBLE PRECISION,
    "psiMemAvg" DOUBLE PRECISION,
    "psiMemMax" DOUBLE PRECISION,
    "psiIoAvg" DOUBLE PRECISION,
    "psiIoMax" DOUBLE PRECISION,

    CONSTRAINT "HostSample5m_pkey" PRIMARY KEY ("hostId","bucketStart")
);

-- CreateTable
CREATE TABLE "HostAlertState" (
    "hostId" TEXT NOT NULL,
    "alert" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HostAlertState_pkey" PRIMARY KEY ("hostId","alert")
);

-- CreateIndex
CREATE INDEX "HostSample_sampledAt_idx" ON "HostSample"("sampledAt");

-- CreateIndex
CREATE INDEX "HostSample5m_bucketStart_idx" ON "HostSample5m"("bucketStart");

