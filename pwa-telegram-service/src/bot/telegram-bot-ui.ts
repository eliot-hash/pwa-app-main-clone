export const authInlineKeyboard = (token: string) => {
  return [
    { text: '✅ Confirm', callback_data: `confirm:${token}` },
    { text: '❌ Cancel', callback_data: `cancel:${token}` },
  ]
}

export const authText = (mode: string) => {
  return mode === 'link'
    ? '🔗 Link your Telegram account to your profile?'
    : '🔐 Confirm login to your account?'
}

export const authMessages = {
  confirmed: '✅ Confirmed!',
  authSuccessText: '✅ Done! You can return to the app now.',
  canceled: '❌ Cancelled',
  cancelSuccessText: '❌ Login cancelled.',
}
