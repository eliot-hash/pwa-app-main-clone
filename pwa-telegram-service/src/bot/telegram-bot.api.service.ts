import { Injectable } from '@nestjs/common'
import axios from 'axios'
import { authInlineKeyboard, authText } from './telegram-bot-ui'

@Injectable()
export class TelegramBotApiService {
  private get apiBase(): string {
    const token = process.env.TELEGRAM_BOT_TOKEN
    return `https://api.telegram.org/bot${token}`
  }

  async sendConfirmButton(
    chatId: number,
    token: string,
    mode: string,
  ): Promise<void> {
    const text = authText(mode)

    await axios.post(`${this.apiBase}/sendMessage`, {
      chat_id: chatId,
      text,
      reply_markup: {
        inline_keyboard: [authInlineKeyboard(token)],
      },
    })
  }

  async answerCallbackQuery(
    callbackQueryId: string,
    text: string,
  ): Promise<void> {
    await axios.post(`${this.apiBase}/answerCallbackQuery`, {
      callback_query_id: callbackQueryId,
      text,
      show_alert: false,
    })
  }

  async sendMessage(chatId: number, text: string): Promise<void> {
    await axios.post(`${this.apiBase}/sendMessage`, {
      chat_id: chatId,
      text,
    })
  }
}
