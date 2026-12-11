-- Widen free-text columns from VARCHAR(191) to TEXT so descriptions and
-- process field values are no longer cut at 191 characters. Widening is
-- lossless; existing data is kept.
--
-- InstanceField.value loses its column default: MySQL does not allow literal
-- defaults on TEXT columns, so the application now always writes the value
-- explicitly (see instance.create).

-- AlterTable
ALTER TABLE `Template` MODIFY `description` TEXT NULL;

-- AlterTable
ALTER TABLE `TemplateTask` MODIFY `description` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `InstanceField` MODIFY `value` TEXT NOT NULL;

-- AlterTable
ALTER TABLE `Team` MODIFY `description` TEXT NULL;

-- AlterTable
ALTER TABLE `Project` MODIFY `description` TEXT NULL;

-- AlterTable
ALTER TABLE `ProjectTask` MODIFY `description` TEXT NULL;

