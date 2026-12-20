import { Button, Message, Modal, Space, Typography } from '@arco-design/web-react';
import type { TFunction } from 'i18next';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const BB_DOWNLOAD_URL = 'https://www.bbui.dev/';

type InstallationIntegrityDialogKind =
  | 'incomplete_installation'
  | 'data_migration'
  | 'database_newer_than_app'
  | 'local_data_repair'
  | 'recoverable_database_corruption'
  | 'transient_concurrent_startup'
  | 'startup_directory'
  | 'backend_exited'
  | 'port_report_timeout'
  | 'startup_failed';

export function openDownloadLatest(): void {
  window.open(BB_DOWNLOAD_URL, '_blank', 'noopener,noreferrer');
}

/**
 * Per-kind dialog configuration: which `common.backendStartup.*` section the
 * copy lives in, and which footer actions the dialog offers. One row per kind
 * replaces the previous per-suffix ternary chains.
 *
 * The downgrade dialog only offers the update action because its root cause is
 * fully understood and the remedy is unambiguous.
 */
const DIALOG_KIND_CONFIG: Record<
  InstallationIntegrityDialogKind,
  {
    i18nSection: string;
    showDownloadLatest?: boolean;
    showRecover?: boolean;
  }
> = {
  incomplete_installation: { i18nSection: 'incompleteInstallation', showDownloadLatest: true },
  data_migration: { i18nSection: 'dataMigration' },
  database_newer_than_app: { i18nSection: 'databaseNewerThanApp', showDownloadLatest: true },
  local_data_repair: { i18nSection: 'localDataRepair' },
  recoverable_database_corruption: {
    i18nSection: 'recoverableDatabaseCorruption',
    showRecover: true,
  },
  transient_concurrent_startup: { i18nSection: 'transientConcurrentStartup' },
  startup_directory: { i18nSection: 'startupDirectory' },
  backend_exited: { i18nSection: 'exited' },
  port_report_timeout: { i18nSection: 'portReportTimeout' },
  startup_failed: { i18nSection: 'startupFailed' },
};

function dialogKindText(t: TFunction, dialogKind: InstallationIntegrityDialogKind, suffix: string): string {
  return t(`common.backendStartup.${DIALOG_KIND_CONFIG[dialogKind].i18nSection}.${suffix}`);
}

export function getInstallationIntegrityTitle(
  t: TFunction,
  dialogKind: InstallationIntegrityDialogKind = 'incomplete_installation'
): string {
  return dialogKindText(t, dialogKind, 'title');
}

export function getBackendStartupInstallationDescription(t: TFunction): string {
  return t('common.backendStartup.incompleteInstallation.description');
}

export function getRuntimeComponentInstallationDescription(t: TFunction, resource: string): string {
  return t('common.backendStartup.incompleteInstallation.runtimeComponentDescription', { resource });
}

export function getInstallationIntegrityDownloadText(t: TFunction): string {
  return t('common.backendStartup.incompleteInstallation.downloadLatest');
}

export function getInstallationIntegrityModalActions(
  t: TFunction,
  options: {
    dialogKind?: InstallationIntegrityDialogKind;
    onDownloadLatest?: () => void;
    onRecoverCorruptedDatabase?: () => Promise<unknown> | void;
  } = {}
): {
  downloadText?: string;
  onDownloadLatest: () => void;
  onRecoverCorruptedDatabase: () => Promise<unknown> | void;
  recoverText?: string;
} {
  const dialogKind = options.dialogKind ?? 'incomplete_installation';
  const config = DIALOG_KIND_CONFIG[dialogKind];
  return {
    downloadText: config.showDownloadLatest ? getInstallationIntegrityDownloadText(t) : undefined,
    onDownloadLatest: options.onDownloadLatest ?? openDownloadLatest,
    onRecoverCorruptedDatabase: options.onRecoverCorruptedDatabase ?? (() => Promise.resolve()),
    recoverText: config.showRecover ? dialogKindText(t, dialogKind, 'confirmRebuild') : undefined,
  };
}

export function getDownloadLatestModalActionProps(t: TFunction): {
  cancelButtonProps: {
    style: {
      display: 'none';
    };
  };
  okText: string;
  onOk: () => void;
} {
  return {
    okText: getInstallationIntegrityDownloadText(t),
    onOk: openDownloadLatest,
    cancelButtonProps: {
      style: {
        display: 'none',
      },
    },
  };
}

export const InstallationIntegrityContent: React.FC<{ description: string }> = ({ description }) => (
  <div className='text-t-1' data-testid='installation-integrity-dialog'>
    <Typography.Paragraph className='mb-0 text-t-secondary' data-testid='installation-integrity-description'>
      {description}
    </Typography.Paragraph>
  </div>
);

export const InstallationIntegrityFooter: React.FC<{
  dialogKind?: InstallationIntegrityDialogKind;
}> = ({ dialogKind = 'incomplete_installation' }) => {
  const { t } = useTranslation();
  const [recovering, setRecovering] = useState(false);
  const actions = getInstallationIntegrityModalActions(t, {
    dialogKind,
    onRecoverCorruptedDatabase: () => window.electronAPI?.recoverCorruptedDatabase?.(),
  });

  const handleRecoverCorruptedDatabase = () => {
    if (recovering) return;
    // Rebuild is destructive (backs up the corrupted DB and creates an empty one),
    // so gate it behind an explicit second confirmation before invoking recovery.
    Modal.confirm({
      title: t('common.backendStartup.recoverableDatabaseCorruption.confirmDialog.title'),
      content: t('common.backendStartup.recoverableDatabaseCorruption.confirmDialog.content'),
      okText: t('common.backendStartup.recoverableDatabaseCorruption.confirmDialog.okText'),
      cancelText: t('common.backendStartup.recoverableDatabaseCorruption.confirmDialog.cancelText'),
      onOk: async () => {
        setRecovering(true);
        try {
          await actions.onRecoverCorruptedDatabase();
        } catch {
          Message.error(t('common.backendStartup.recoverableDatabaseCorruption.rebuildFailed'));
          setRecovering(false);
        }
      },
    });
  };

  return (
    <Space>
      {actions.downloadText ? (
        <Button data-testid='installation-integrity-download' type='primary' onClick={actions.onDownloadLatest}>
          {actions.downloadText}
        </Button>
      ) : null}
      {actions.recoverText ? (
        <Button
          data-testid='recoverable-database-corruption-rebuild'
          loading={recovering}
          status='danger'
          type='outline'
          onClick={handleRecoverCorruptedDatabase}
        >
          {actions.recoverText}
        </Button>
      ) : null}
    </Space>
  );
};

type InstallationIntegrityModalController = ReturnType<typeof Modal.useModal>[0];

export function showInstallationIntegrityModal(
  modal: InstallationIntegrityModalController,
  t: TFunction,
  description: string,
  dialogKind: InstallationIntegrityDialogKind = 'incomplete_installation'
): ReturnType<InstallationIntegrityModalController['error']> {
  return modal.error({
    title: getInstallationIntegrityTitle(t, dialogKind),
    content: <InstallationIntegrityContent description={description} />,
    footer: <InstallationIntegrityFooter dialogKind={dialogKind} />,
    closable: false,
    maskClosable: false,
  });
}

export const InstallationIntegrityModalHost: React.FC<{
  description: string;
  dialogKind?: InstallationIntegrityDialogKind;
}> = ({ description, dialogKind = 'incomplete_installation' }) => {
  const [modal, modalContextHolder] = Modal.useModal();
  const { t } = useTranslation();
  const shownRef = useRef(false);

  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    showInstallationIntegrityModal(modal, t, description, dialogKind);
  }, [description, dialogKind, modal, t]);

  return <>{modalContextHolder}</>;
};
