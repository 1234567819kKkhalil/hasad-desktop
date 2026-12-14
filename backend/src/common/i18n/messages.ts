type Dict = Record<string, { ar: string; en: string }>;

export const MESSAGES: Dict = {
  'errors.unauthorized': { ar: 'يجب تسجيل الدخول', en: 'Please sign in' },
  'errors.sessionExpired': { ar: 'انتهت الجلسة، سجّل الدخول من جديد', en: 'Session expired, please sign in again' },
  'errors.forbidden': { ar: 'ليس لديك صلاحية لهذا الإجراء', en: 'You do not have permission for this action' },
  'errors.badCredentials': { ar: 'اسم المستخدم أو كلمة المرور غير صحيحة', en: 'Invalid username or password' },
  'errors.userInactive': { ar: 'هذا الحساب موقوف', en: 'This account is disabled' },
  'errors.notFound': { ar: 'السجل غير موجود', en: 'Record not found' },
  'errors.duplicateNationalId': { ar: 'رقم الهوية مسجّل مسبقاً', en: 'National ID already exists' },
  'errors.duplicateUsername': { ar: 'اسم المستخدم مستخدم مسبقاً', en: 'Username already taken' },
  'errors.duplicateCode': { ar: 'رمز الموظف هذا مستخدم لموظف ثاني، اختر رمز مختلف', en: 'This employee code is already used by another employee' },
  'errors.syncInvalid': { ar: 'الملف مش حزمة نقل بيانات من حصاد، أو تالف', en: 'This is not a valid Hasad data package' },
  'errors.codeRequired': { ar: 'لازم تكتب رمز خاص للموظف (مثلاً R100)', en: 'An employee code is required (e.g. R100)' },
  'errors.duplicateName': { ar: 'الاسم موجود مسبقاً', en: 'Name already exists' },
  'errors.invalidRecipient': { ar: 'المستلم ليس من أفراد هذه الأسرة', en: 'Recipient is not a member of this family' },
  'errors.invalidFile': {
    ar: 'نوع الملف غير مسموح (الصورة: صور فقط، السيرة: PDF أو Word، باقي الأوراق: صور أو PDF أو Word)',
    en: 'File type not allowed (photo: images only, biography: PDF or Word, other documents: images, PDF or Word)',
  },
  'errors.cannotDeleteSelf': { ar: 'لا يمكنك حذف حسابك', en: 'You cannot delete your own account' },
  'errors.lastAdmin': { ar: 'لا يمكن إزالة آخر مدير للنظام', en: 'Cannot remove the last administrator' },
  'errors.backupInvalid': { ar: 'ملف النسخة الاحتياطية غير صالح', en: 'Invalid backup file' },
  'errors.tooManyRequests': { ar: 'محاولات كثيرة، حاول بعد قليل', en: 'Too many attempts, try again shortly' },
  'errors.validation': { ar: 'بيانات غير صحيحة', en: 'Invalid data' },
  'errors.server': { ar: 'حدث خطأ غير متوقع', en: 'Unexpected error' },
  'errors.inUse': { ar: 'لا يمكن الحذف لأنه مستخدم في سجلات أخرى', en: 'Cannot delete, it is used by other records' },
};

export function tr(key: string, lang: 'ar' | 'en' = 'ar'): string {
  return MESSAGES[key]?.[lang] ?? key;
}
