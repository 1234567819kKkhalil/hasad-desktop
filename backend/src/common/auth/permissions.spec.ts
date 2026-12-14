import { can, exportActionFor, PERMISSION_TEMPLATES, sanitizePermissions, SECTIONS, type AuthUser } from './permissions.js';

const user = (permissions: AuthUser['permissions'], isAdmin = false): AuthUser => ({
  id: 'u1', username: 'emp', code: 'R100', fullName: 'موظف', isAdmin, permissions,
});

describe('sanitizePermissions', () => {
  it('drops unknown sections and actions', () => {
    expect(sanitizePermissions({ martyrs: ['view', 'hack'], nope: ['view'] })).toEqual({ martyrs: ['view'] });
  });
  it('turns the old "export" permission into excel + pdf', () => {
    expect(sanitizePermissions({ benefits: ['export'] })).toEqual({ benefits: ['excel', 'pdf'] });
  });
  it('removes duplicates and empty sections', () => {
    expect(sanitizePermissions({ martyrs: ['view', 'view'], widows: [] })).toEqual({ martyrs: ['view'] });
  });
  it('handles garbage input', () => {
    expect(sanitizePermissions(null)).toEqual({});
    expect(sanitizePermissions('x')).toEqual({});
    expect(sanitizePermissions({ martyrs: 'view' })).toEqual({});
  });
});

describe('can', () => {
  it('admin can do everything', () => {
    for (const s of SECTIONS) expect(can(user({}, true), s, 'delete')).toBe(true);
  });
  it('employee only has granted actions', () => {
    const u = user({ martyrs: ['view', 'create'] });
    expect(can(u, 'martyrs', 'view')).toBe(true);
    expect(can(u, 'martyrs', 'delete')).toBe(false);
    expect(can(u, 'users', 'view')).toBe(false);
  });
  it('generic export means excel OR pdf', () => {
    expect(can(user({ martyrs: ['excel'] }), 'martyrs', 'export')).toBe(true);
    expect(can(user({ martyrs: ['pdf'] }), 'martyrs', 'export')).toBe(true);
    expect(can(user({ martyrs: ['view'] }), 'martyrs', 'export')).toBe(false);
  });
});

describe('exportActionFor', () => {
  it('maps file format to the needed permission', () => {
    expect(exportActionFor('xlsx')).toBe('excel');
    expect(exportActionFor('pdf')).toBe('pdf');
    expect(exportActionFor('doc')).toBe('pdf');
    expect(exportActionFor(undefined)).toBe('export');
  });
});

describe('templates', () => {
  it('only use valid sections/actions', () => {
    for (const t of Object.values(PERMISSION_TEMPLATES)) expect(sanitizePermissions(t)).toEqual(t);
  });
  it('supervisor never manages users, backups or audit', () => {
    const s = PERMISSION_TEMPLATES.supervisor;
    expect(s.users).toBeUndefined();
    expect(s.backups).toBeUndefined();
    expect(s.audit).toBeUndefined();
  });
  it('data entry employees can export a USB package', () => {
    expect(PERMISSION_TEMPLATES.dataEntry.sync).toEqual(['view']);
  });
});
