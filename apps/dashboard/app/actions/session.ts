'use server';

import { revalidatePath } from 'next/cache';
import { verifyPin } from '@/lib/auth/pin';
import { endSession, isUnlockConfigured, startSession } from '@/lib/auth/session';

export type UnlockState = { error: string | null };

export async function unlockServerDetail(_prev: UnlockState, form: FormData): Promise<UnlockState> {
  if (!isUnlockConfigured()) return { error: 'Unlocking is not configured on the server.' };
  const result = await verifyPin(form.get('pin'));
  if (!result.ok) return { error: result.error };
  await startSession();
  revalidatePath('/server');
  return { error: null };
}

export async function lockServerDetail(): Promise<void> {
  await endSession();
  revalidatePath('/server');
}
