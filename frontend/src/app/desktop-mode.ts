// تطبيق الدسكتوب: السيرفر على نفس الجهاز، فالنظام دايماً "متصل" حتى لو ما في إنترنت.
// بدون هاد، المتصفح بيعتبر نفسه أوفلاين وبيحط كل الحفظ بالطابور.
const local = ['127.0.0.1', 'localhost'].includes(location.hostname)
if (local) {
  try {
    Object.defineProperty(Navigator.prototype, 'onLine', { get: () => true, configurable: true })
  } catch {
    /* ignore */
  }
}
export const isDesktop = local
