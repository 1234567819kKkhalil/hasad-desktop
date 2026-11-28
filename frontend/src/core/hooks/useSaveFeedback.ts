import { App } from 'antd'
import { useTranslation } from 'react-i18next'
import { errorMessage, isQueued } from '../api/client'

/** رسالة موحّدة بعد الحفظ: نجاح / حفظ على الجهاز / تعارض / خطأ */
export function useSaveFeedback() {
  const { message } = App.useApp()
  const { t } = useTranslation()
  return {
    done(result: unknown, okKey = 'common.saved') {
      if (isQueued(result)) message.info(t('common.savedOffline'), 4)
      else if (result && typeof result === 'object' && (result as { conflict?: boolean }).conflict)
        message.warning(t('common.conflict'), 6)
      else message.success(t(okKey))
    },
    fail(e: unknown) {
      message.error(errorMessage(e, t('errors.generic')))
    },
  }
}
