import { useEffect, useRef, useState } from 'react'
import './ChatWidget.css'

const STORAGE_KEY = 'pcb-chat-session-id'
const QUICK_REPLIES = [
  'Courses offered',
  'Fees and batches',
  'Book a free demo',
  'Past results',
  'Talk to a counsellor',
]
const COURSE_OPTIONS = [
  'CMA Foundation',
  'CMA Inter',
  'CMA Final',
  'CA Foundation/CPT',
  'CA Inter/IPCC',
  'CA Final',
  'CS Foundation',
  'CS Executive',
  'CS Professional',
  'Not sure',
]

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.random() * 16 | 0
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}

function greetingMessage() {
  return {
    id: createId(),
    role: 'assistant',
    content: 'Hi! I’m the assistant for Dr Santosh Rai Institute (PC). Ask me about our CMA, CA and CS courses, results, or how to connect with our team.',
  }
}

function getSessionId() {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY)
    if (stored) return stored
    const created = createId()
    sessionStorage.setItem(STORAGE_KEY, created)
    return created
  } catch {
    return createId()
  }
}

function readTranscript(sessionId) {
  try {
    const saved = sessionStorage.getItem(`pcb-chat-transcript:${sessionId}`)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.every((message) =>
        ['assistant', 'user'].includes(message.role) && typeof message.content === 'string',
      )) {
        return parsed.map((message) => ({
          ...message,
          streaming: false,
          error: message.error || Boolean(message.streaming),
        }))
      }
    }
  } catch {
    // Continue with a fresh conversation when browser storage is unavailable or malformed.
  }
  return [greetingMessage()]
}

function safeApiBase() {
  return (import.meta.env.VITE_API_URL || 'https://backend-seven-weld-2nli4crhaa.vercel.app/').replace(/\/+$/, '')
}

function ChatIcon({ close = false }) {
  return close
    ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L4 20l1.2-4A7.5 7.5 0 0 1 4.5 12 7.5 7.5 0 0 1 12 4.5h.5A7.5 7.5 0 0 1 20 11v.5Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></svg>
}

function parseSseFrame(frame) {
  let event = 'message'
  const data = []
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    if (line.startsWith('data:')) data.push(line.slice(5).trim())
  }
  if (!data.length) return null
  try {
    return { event, data: JSON.parse(data.join('\n')) }
  } catch {
    return null
  }
}

function ChatWidget() {
  const [initialChat] = useState(() => {
    const initialSessionId = getSessionId()
    return { sessionId: initialSessionId, messages: readTranscript(initialSessionId) }
  })
  const [sessionId, setSessionId] = useState(initialChat.sessionId)
  const [messages, setMessages] = useState(initialChat.messages)
  const [open, setOpen] = useState(false)
  const [dismissedGreeting, setDismissedGreeting] = useState(() => window.scrollY > 0)
  const [messageText, setMessageText] = useState('')
  const [loading, setLoading] = useState(false)
  const [quickFormOpen, setQuickFormOpen] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', course: '', consent: false })
  const [formError, setFormError] = useState('')
  const panelRef = useRef(null)
  const inputRef = useRef(null)
  const toggleRef = useRef(null)
  const messageListRef = useRef(null)
  const abortRef = useRef(null)
  const stopRef = useRef(false)
  useEffect(() => {
    try {
      const persistTimer = window.setTimeout(() => {
        try {
          sessionStorage.setItem(STORAGE_KEY, sessionId)
          sessionStorage.setItem(`pcb-chat-transcript:${sessionId}`, JSON.stringify(messages))
        } catch {
          // The chat remains usable when session storage is disabled.
        }
      }, 100)
      return () => window.clearTimeout(persistTimer)
    } catch {
      // The chat remains usable when session storage is disabled.
    }
  }, [messages, sessionId])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    const messageList = messageListRef.current
    messageList?.scrollTo({ top: messageList.scrollHeight, behavior })
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
    }
  }, [open])

  useEffect(() => {
    const dismissGreetingOnScroll = () => {
      if (window.scrollY <= 0) return
      setDismissedGreeting(true)
      window.removeEventListener('scroll', dismissGreetingOnScroll)
    }

    if (window.scrollY > 0) return undefined

    window.addEventListener('scroll', dismissGreetingOnScroll, { passive: true })
    return () => window.removeEventListener('scroll', dismissGreetingOnScroll)
  }, [])

  useEffect(() => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    const messageList = messageListRef.current
    messageList?.scrollTo({ top: messageList.scrollHeight, behavior })
  }, [messages, loading])

  useEffect(() => () => abortRef.current?.abort(), [])

  const addAssistantError = (id, content) => {
    setMessages((current) => current.map((message) =>
      message.id === id ? { ...message, content, error: true, streaming: false } : message,
    ))
  }

  const sendMessage = async (rawText, retryId = null) => {
    const text = rawText.trim().slice(0, 500)
    if (!text || loading) return
    setOpen(true)
    setDismissedGreeting(true)
    setMessageText('')
    setFormError('')
    setQuickFormOpen(false)
    const userMessage = { id: createId(), role: 'user', content: text }
    const assistantId = retryId || createId()
    if (retryId) {
      setMessages((current) => current.map((message) =>
        message.id === retryId
          ? { ...message, content: '', error: false, inquirySaved: false, streaming: true }
          : message,
      ))
    } else {
      setMessages((current) => [...current, userMessage, {
        id: assistantId,
        role: 'assistant',
        content: '',
        streaming: true,
      }])
    }

    setLoading(true)
    stopRef.current = false
    const controller = new AbortController()
    abortRef.current = controller
    let responseText = ''
    try {
      const response = await fetch(`${safeApiBase()}/api/chat?stream=true`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message: text }),
        signal: controller.signal,
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        const friendly = response.status === 429
          ? 'We’ve reached the chat limit for now. Please wait a moment or call our team.'
          : payload?.error?.message || 'The chat service is temporarily unavailable.'
        throw new Error(friendly)
      }
      if (!response.body) throw new Error('Your browser could not open the chat stream. Please try again.')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let completed = false
      const processFrame = (frame) => {
        const parsed = parseSseFrame(frame)
        if (!parsed) return
        if (parsed.event === 'token') {
          responseText += parsed.data.token || ''
          setMessages((current) => current.map((message) =>
            message.id === assistantId ? { ...message, content: responseText } : message,
          ))
        } else if (parsed.event === 'reset') {
          responseText = ''
          setMessages((current) => current.map((message) =>
            message.id === assistantId ? { ...message, content: '' } : message,
          ))
        } else if (parsed.event === 'done') {
          completed = true
          if (!responseText && parsed.data.reply) responseText = parsed.data.reply
          setMessages((current) => current.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  content: responseText,
                  streaming: false,
                  inquirySaved: Boolean(parsed.data.inquiry_saved),
                  error: Boolean(parsed.data.error),
                }
              : message,
          ))
          if (parsed.data.error) {
            addAssistantError(assistantId, responseText || 'The chat service is temporarily unavailable.')
          }
          if (/name|phone|callback|call back|enquiry details/i.test(responseText)) {
            setQuickFormOpen(true)
          }
        }
      }

      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const frames = buffer.replace(/\r\n/g, '\n').split('\n\n')
        buffer = frames.pop() || ''
        frames.forEach(processFrame)
      }
      buffer += decoder.decode()
      if (buffer.trim()) processFrame(buffer)
      if (!completed && !stopRef.current) throw new Error('The connection ended before a reply arrived.')
    } catch (error) {
      if (error.name === 'AbortError' && stopRef.current) {
        setMessages((current) => current.map((message) =>
          message.id === assistantId
            ? { ...message, content: responseText ? `${responseText}\n\nResponse stopped.` : 'Response stopped.', streaming: false }
            : message,
        ))
      } else {
        addAssistantError(
          assistantId,
          error.message || 'I couldn’t connect just now. Please try again.',
        )
      }
    } finally {
      setLoading(false)
      abortRef.current = null
    }
  }

  const stopResponse = () => {
    stopRef.current = true
    abortRef.current?.abort()
  }

  const startNewChat = async () => {
    abortRef.current?.abort()
    try {
      await fetch(`${safeApiBase()}/api/chat/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      })
    } catch {
      // A new client session still starts cleanly when the API is unreachable.
    }
    const nextSessionId = createId()
    setSessionId(nextSessionId)
    setMessages([greetingMessage()])
    setLoading(false)
    setQuickFormOpen(false)
    setFormError('')
  }

  const closePanel = () => {
    setOpen(false)
    requestAnimationFrame(() => toggleRef.current?.focus())
  }

  const onPanelKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closePanel()
      return
    }
    if (event.key !== 'Tab' || !panelRef.current) return
    const controls = [...panelRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]')]
      .filter((element) => element.getClientRects().length > 0)
    if (!controls.length) return
    if (event.shiftKey && document.activeElement === controls[0]) {
      event.preventDefault()
      controls[controls.length - 1].focus()
    } else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) {
      event.preventDefault()
      controls[0].focus()
    }
  }

  const submitQuickForm = (event) => {
    event.preventDefault()
    if (loading) {
      setFormError('Please wait for the current response to finish.')
      return
    }
    const normalizedPhone = form.phone.replace(/[\s()-]/g, '')
    if (form.name.trim().length < 2) {
      setFormError('Please enter your name.')
      return
    }
    if (!/^(?:\+?91)?[6-9]\d{9}$/.test(normalizedPhone)) {
      setFormError('Enter a valid 10-digit Indian mobile number.')
      return
    }
    if (!form.course) {
      setFormError('Choose a course you are interested in.')
      return
    }
    if (!form.consent) {
      setFormError('Please agree to a callback before sending your details.')
      return
    }
    const details = `I agree to be called by the PC team. My name is ${form.name.trim()}, my phone is ${form.phone.trim()}, and I am interested in ${form.course}. Please arrange a callback.`
    setForm({ name: '', phone: '', course: '', consent: false })
    sendMessage(details)
  }

  const retryMessage = (assistantId) => {
    const index = messages.findIndex((message) => message.id === assistantId)
    const previousUser = messages.slice(0, index).reverse().find((message) => message.role === 'user')
    if (previousUser) sendMessage(previousUser.content, assistantId)
  }

  const hasUserMessage = messages.some((message) => message.role === 'user')

  return (
    <div className={`pcb-chat-widget ${open ? 'is-open' : ''}`}>
      {!dismissedGreeting && !open && (
        <div className="pcb-chat-greeting">
          <button type="button" className="pcb-chat-greeting-close" onClick={() => setDismissedGreeting(true)} aria-label="Dismiss chat greeting">×</button>
          <strong>Questions about your next step?</strong>
          <span>Ask the institute here.</span>
        </div>
      )}
      {!open && <button
        className="pcb-chat-launcher"
        type="button"
        ref={toggleRef}
        onClick={() => { setOpen(true); setDismissedGreeting(true) }}
        aria-label="Open Dr Santosh Rai Institute chat assistant"
        aria-expanded={open}
        aria-controls="pcb-chat-panel"
      >
        <ChatIcon />
        {!dismissedGreeting && <span className="pcb-chat-launcher-pulse" aria-hidden="true" />}
      </button>}

      {open && <section
        className="pcb-chat-panel"
        id="pcb-chat-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Chat with Dr Santosh Rai Institute (PC)"
        ref={panelRef}
        onKeyDown={onPanelKeyDown}
      >
        <header className="pcb-chat-header">
          <div className="pcb-chat-brand-icon"><ChatIcon /></div>
          <div className="pcb-chat-header-copy">
            <strong>Dr Santosh Rai Institute (PC)</strong>
            <span><i aria-hidden="true" /> Here to help</span>
          </div>
          <button type="button" className="pcb-chat-header-action" onClick={startNewChat} aria-label="Start a new chat">New chat</button>
          <button type="button" className="pcb-chat-close" onClick={closePanel} aria-label="Close chat"><ChatIcon close /></button>
        </header>

        <div className="pcb-chat-messages" ref={messageListRef} aria-live="polite" aria-relevant="additions text">
          {messages.map((message) => <article
            className={`pcb-chat-message is-${message.role} ${message.error ? 'has-error' : ''}`}
            key={message.id}
          >
            {message.role === 'assistant' && <span className="pcb-chat-avatar" aria-hidden="true">PC</span>}
            <div className="pcb-chat-message-content">
              {message.content && <p>{message.content}</p>}
              {message.streaming && <span className="pcb-chat-typing" aria-label="Assistant is replying"><i /><i /><i /></span>}
              {message.inquirySaved && <span className="pcb-chat-saved" role="status">Callback request sent to the PC team.</span>}
              {message.error && <button type="button" className="pcb-chat-retry" onClick={() => retryMessage(message.id)}>Retry response</button>}
            </div>
          </article>)}

          {!hasUserMessage && <div className="pcb-chat-quick-replies" aria-label="Suggested questions">
            <span>Popular questions</span>
            {QUICK_REPLIES.map((reply) => <button key={reply} type="button" onClick={() => sendMessage(reply)}>{reply}</button>)}
          </div>}

          {quickFormOpen && <form className="pcb-chat-enquiry" onSubmit={submitQuickForm} noValidate>
            <div className="pcb-chat-enquiry-heading">
              <strong>Request a callback</strong>
              <button type="button" onClick={() => setQuickFormOpen(false)} aria-label="Close callback form">×</button>
            </div>
            <label htmlFor="chat-name">Your name</label>
            <input id="chat-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={100} autoComplete="name" />
            <label htmlFor="chat-phone">Mobile number</label>
            <input id="chat-phone" type="tel" inputMode="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} maxLength={16} autoComplete="tel" />
            <label htmlFor="chat-course">Course interested in</label>
            <select id="chat-course" value={form.course} onChange={(event) => setForm({ ...form, course: event.target.value })}>
              <option value="">Select a course</option>
              {COURSE_OPTIONS.map((course) => <option key={course}>{course}</option>)}
            </select>
            <label className="pcb-chat-consent">
              <input type="checkbox" checked={form.consent} onChange={(event) => setForm({ ...form, consent: event.target.checked })} />
              <span>I agree that the PC team may call me about this enquiry.</span>
            </label>
            {formError && <span className="pcb-chat-form-error" role="alert">{formError}</span>}
            <button type="submit" className="pcb-chat-enquiry-submit">Request callback</button>
          </form>}
        </div>

        <div className="pcb-chat-contact-links">
          <button type="button" onClick={() => setQuickFormOpen((value) => !value)}>Quick enquiry</button>
          <a href="tel:+910000000000">Call us</a>
          <a href="https://wa.me/910000000000" target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
        <form className="pcb-chat-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(messageText) }}>
          <label className="sr-only" htmlFor="pcb-chat-input">Write your message</label>
          <textarea
            id="pcb-chat-input"
            ref={inputRef}
            value={messageText}
            onChange={(event) => setMessageText(event.target.value.slice(0, 500))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                sendMessage(messageText)
              }
            }}
            placeholder="Write a message..."
            rows={1}
            maxLength={500}
            disabled={loading}
          />
          {loading
            ? <button className="pcb-chat-send is-stop" type="button" onClick={stopResponse} aria-label="Stop response">■</button>
            : <button className="pcb-chat-send" type="submit" disabled={!messageText.trim()} aria-label="Send message">↑</button>}
        </form>
        <div className="pcb-chat-footer-note">Please avoid sharing sensitive personal information.</div>
      </section>}
    </div>
  )
}

export default ChatWidget
