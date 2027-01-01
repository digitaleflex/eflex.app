-- Priorité 4 (#6) : traçabilité des volumes persistants et de leurs sauvegardes.

CREATE TABLE "ProjectVolume" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "appId" TEXT,
    "name" TEXT NOT NULL,
    "mountPath" TEXT NOT NULL,
    "coolifyStorageUuid" TEXT,
    "backupId" TEXT,
    "backupScheduledAt" TIMESTAMP(3),
    "lastBackupAt" TIMESTAMP(3),
    "lastBackupStatus" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectVolume_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProjectVolume_projectId_mountPath_key" ON "ProjectVolume"("projectId", "mountPath");
CREATE INDEX "ProjectVolume_projectId_idx" ON "ProjectVolume"("projectId");
CREATE INDEX "ProjectVolume_appId_idx" ON "ProjectVolume"("appId");
CREATE INDEX "ProjectVolume_coolifyStorageUuid_idx" ON "ProjectVolume"("coolifyStorageUuid");

ALTER TABLE "ProjectVolume" ADD CONSTRAINT "ProjectVolume_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectVolume" ADD CONSTRAINT "ProjectVolume_appId_fkey" FOREIGN KEY ("appId") REFERENCES "ProjectApp"("id") ON DELETE SET NULL ON UPDATE CASCADE;
