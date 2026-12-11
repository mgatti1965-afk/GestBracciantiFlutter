import { parseBackupHeaderDate } from '../domain/backupCsv';
import { formatDateTime, showConfirmDialog, type ToastController } from '../ui/utils';
import type { AppRepository } from './appRepository';
import { googleDriveService } from './googleDriveService';

export function formatSyncDate(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Mai';
  const ts = parseBackupHeaderDate(dateStr);
  return ts !== null ? formatDateTime(ts) : dateStr;
}

export type SaveToDriveResult =
  | { status: 'synced'; exportDate: Date; headerDate: string }
  | { status: 'blocked_by_cloud' };

/**
 * Carica lo stato corrente su Google Drive e aggiorna la data di allineamento
 * locale senza creare o scaricare alcun file CSV sul dispositivo.
 */
export async function saveToGoogleDrive(params: {
  repo: AppRepository;
  toast: ToastController;
}): Promise<SaveToDriveResult> {
  const { repo, toast } = params;

  if (!googleDriveService.isSignedIn()) {
    await googleDriveService.signIn();
  }

  const settings = await repo.getSettings();

  toast.show('Salvataggio su Google Drive in corso...');
  const latestCloud = await googleDriveService.getLatestBackupFile();
  if (latestCloud) {
    const cloudTimestamp = latestCloud.headerTimestamp;
    const localImportTimestamp = parseBackupHeaderDate(settings.lastImportDate);
    if (cloudTimestamp !== null && localImportTimestamp !== null && cloudTimestamp > localImportTimestamp) {
      showConfirmDialog({
        title: 'Salvataggio Bloccato: Serve Allineamento',
        message: `Impossibile salvare su Drive: sul cloud è presente un aggiornamento più recente (${formatSyncDate(latestCloud.headerDate)}) rispetto a questo dispositivo (${formatSyncDate(settings.lastImportDate)}).\n\nRipristina prima i dati da Drive per non sovrascrivere le modifiche fatte da un altro dispositivo.`,
        confirmLabel: 'Ho capito',
        cancelLabel: '',
        onConfirm: () => {},
      });
      return { status: 'blocked_by_cloud' };
    }
  }

  const { filename, csvContent, exportDate, headerDate } = await repo.exportFullBackup(false);
  await googleDriveService.uploadBackupFile(csvContent);
  await repo.commitBackupSync({ filename, csvContent, exportDate, headerDate });

  toast.show('Dati salvati su Google Drive!');
  return { status: 'synced', exportDate, headerDate };
}
