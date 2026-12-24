-- Indexes for the team overview, the project lists and the time report. They
-- only add access paths; no data is changed.

-- CreateIndex
CREATE INDEX `InstanceTemplate_teamId_createdAt_idx` ON `InstanceTemplate`(`teamId`, `createdAt`);

-- CreateIndex
CREATE INDEX `InstanceTemplate_teamId_status_closedAt_idx` ON `InstanceTemplate`(`teamId`, `status`, `closedAt`);

-- CreateIndex
CREATE INDEX `ProjectTask_projectId_status_editorId_idx` ON `ProjectTask`(`projectId`, `status`, `editorId`);

-- CreateIndex
CREATE INDEX `TimeEntry_date_idx` ON `TimeEntry`(`date`);
