import { describe, expect, it } from 'vitest';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { DEMO_USER_IDS } from '../frontend/src/services/demoSeed.ts';

describe('Authentication, Registration & Role Routing Service', () => {
  it('registers a new patron account with minimum password validation and immediate session', async () => {
    const svc = new DemoLibraryService();

    await expect(
      svc.signUpWithPassword('newreader@nalanda.in', '123', 'New Reader')
    ).rejects.toThrow(/at least 6 characters/i);

    const outcome = await svc.signUpWithPassword(
      'NewReader@Nalanda.IN',
      'Secret123!',
      'Diya Sharma'
    );
    expect(outcome.sessionCreated).toBe(true);
    expect(outcome.needsEmailConfirmation).toBe(false);
    expect(outcome.email).toBe('newreader@nalanda.in');

    const current = await svc.getCurrentMember();
    expect(current?.full_name).toBe('Diya Sharma');
    expect(current?.role).toBe('patron');

    await expect(
      svc.signUpWithPassword('newreader@nalanda.in', 'Secret123!', 'Dup User')
    ).rejects.toThrow(/already registered/i);
  });

  it('signs in existing patron and admin accounts and rejects empty passwords or unknown emails', async () => {
    const svc = new DemoLibraryService();
    await svc.signOut();
    expect(await svc.getCurrentMember()).toBeNull();

    await expect(svc.signInWithPassword('arundhati@nalanda.in', '')).rejects.toThrow(
      /Password is required/i
    );
    await expect(svc.signInWithPassword('unknown@nalanda.in', 'pass123')).rejects.toThrow(
      /No demo member matches/i
    );

    const admin = await svc.signInWithPassword('arundhati@nalanda.in', 'demo-pass');
    expect(admin?.id).toBe(DEMO_USER_IDS.admin);
    expect(admin?.role).toBe('admin');

    const patron = await svc.signInWithPassword('ananya@nalanda.in', 'demo-pass');
    expect(patron?.id).toBe(DEMO_USER_IDS.ananya);
    expect(patron?.role).toBe('patron');
  });
});
