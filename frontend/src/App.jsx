import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import TopperGallery from './components/TopperGallery.jsx'
import ChatWidget from './components/ChatWidget.jsx'
import { scrollToSection, scrollToTop } from './scrollManager.js'
import './App.css'

gsap.registerPlugin(useGSAP)
const BackgroundScene = lazy(() => import('./components/BackgroundScene.jsx'))

const courses = {
  CMA: [
    { level: 'Foundation', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Build your accounting and business fundamentals with a clear, exam-focused plan.' },
    { level: 'Inter', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Go deeper into the core subjects with guided practice and personal doubt support.' },
    { level: 'Final', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Prepare for your final papers with focused revision, mock tests and mentoring.' },
  ],
  CA: [
    { level: 'CPT', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Start your CA journey with strong concepts and a steady, structured study rhythm.' },
    { level: 'IPCC / Inter', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Master the papers with expert-led classes, practice plans and ongoing guidance.' },
    { level: 'Final', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Bring your preparation together with exam-focused teaching and revision support.' },
  ],
  CS: [
    { level: 'Foundation', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Get a strong start in business, law and communication with supportive teaching.' },
    { level: 'Executive', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Strengthen your professional knowledge with guided classes and regular practice.' },
    { level: 'Professional', duration: 'Placeholder — confirm', type: 'Placeholder — confirm', description: 'Prepare for the final stage with focused learning, mock papers and mentoring.' },
  ],
}

const unsplashImage = (id, width, height, crop = 'center') => (
  `https://images.unsplash.com/${id}?auto=format&fit=crop&crop=${crop}&w=${width}&h=${height}&q=80`
)

const archive = [
  ...['Dec 2017', 'Jun 2017', 'Dec 2016', 'Jun 2016', 'Dec 2015', 'Jun 2015'].flatMap((session) => [
    { course: 'CMA', level: 'Final', session },
    { course: 'CMA', level: 'Inter', session },
  ]),
  ...['Dec 2023', 'Jun 2023', 'Dec 2022', 'Aug 2022', 'Dec 2021', 'Sep 2021', 'Dec 2020', 'Sep 2020', 'Dec 2019', 'Jun 2019', 'Jun 2018', 'Jun 2017', 'Dec 2016', 'Jun 2016', 'Dec 2015'].map((session) => ({ course: 'CMA', level: 'Foundation', session })),
  ...['Nov 2017', 'Nov 2016', 'May 2016', 'Nov 2015', 'May 2015'].map((session) => ({ course: 'CA', level: 'IPCC', session })),
  ...['Dec 2017', 'Dec 2016', 'Jun 2016', 'Dec 2015', 'Jun 2015'].map((session) => ({ course: 'CA', level: 'CPT', session })),
  ...['Dec 2017', 'Dec 2016', 'Jun 2016', 'Dec 2015'].map((session) => ({ course: 'CS', level: 'Executive', session })),
  ...['Dec 2017', 'Jun 2017', 'Dec 2016', 'Jun 2016', 'Dec 2015', 'Jun 2015'].map((session) => ({ course: 'CS', level: 'Foundation', session })),
].sort((a, b) => {
  const [monthA, yearA] = a.session.split(' ')
  const [monthB, yearB] = b.session.split(' ')
  return Number(yearB) - Number(yearA) || ['Dec', 'Nov', 'Sep', 'Aug', 'Jun', 'May'].indexOf(monthA) - ['Dec', 'Nov', 'Sep', 'Aug', 'Jun', 'May'].indexOf(monthB)
})

const topperHighlights = [
  { course: 'CMA', level: 'Foundation', session: 'Dec 2023', name: 'Student name placeholder', rank: 'AIR 12*', result: 'AIR 12*', note: 'Rank placeholder', image: unsplashImage('photo-1494790108377-be9c29b29330', 700, 930, 'faces'), imageAlt: 'Illustrative stock portrait, not the named demo achiever', imageLabel: 'Illustrative stock photo', accentColor: '#a93220', details: 'Achievement details and verified marks are placeholders. Replace them with confirmed student results before publishing.' },
  { course: 'CMA', level: 'Inter', session: 'Dec 2017', name: 'Student name placeholder', rank: 'All India Rank*', result: 'All India Rank*', note: 'Rank placeholder', image: unsplashImage('photo-1500648767791-00dcc994a43e', 700, 930, 'faces'), imageAlt: 'Illustrative stock portrait, not the named demo achiever', imageLabel: 'Illustrative stock photo', accentColor: '#c2410c', details: 'Achievement details and verified marks are placeholders. Replace them with confirmed student results before publishing.' },
  { course: 'CA', level: 'IPCC', session: 'Nov 2017', name: 'Student name placeholder', rank: 'Top scorer*', result: 'Top scorer*', note: 'Marks placeholder', image: unsplashImage('photo-1580489944761-15a19d654956', 700, 930, 'faces'), imageAlt: 'Illustrative stock portrait, not the named demo achiever', imageLabel: 'Illustrative stock photo', accentColor: '#8f2823', details: 'Achievement details and verified marks are placeholders. Replace them with confirmed student results before publishing.' },
]

const faculty = [
  { name: 'Faculty name placeholder', subject: 'CMA · Cost Accounting', bio: 'A patient, concept-first approach to help students build confidence in every chapter.', image: unsplashImage('photo-1544005313-94ddf0286df2', 700, 930, 'faces') },
  { name: 'Faculty name placeholder', subject: 'CA · Accounts & Taxation', bio: 'Turns complex topics into clear steps, supported by practice and timely feedback.', image: unsplashImage('photo-1506794778202-cad84cf45f1d', 700, 930, 'faces') },
  { name: 'Faculty name placeholder', subject: 'CS · Company Law', bio: 'Brings practical context to the classroom and keeps exam preparation on track.', image: unsplashImage('photo-1580489944761-15a19d654956', 700, 930, 'faces') },
]

const testimonials = [
  { quote: 'The regular tests and doubt sessions helped me stay consistent. The teachers made even difficult topics feel manageable.', name: 'Student name placeholder', detail: 'CMA student · testimonial placeholder', image: unsplashImage('photo-1494790108377-be9c29b29330', 160, 160, 'faces') },
  { quote: 'We always knew what our child was studying and where more support was needed. That guidance made a real difference.', name: 'Parent name placeholder', detail: 'Parent · testimonial placeholder', image: unsplashImage('photo-1500648767791-00dcc994a43e', 160, 160, 'faces') },
  { quote: 'The classroom environment kept me motivated. I could ask questions freely and get help whenever I needed it.', name: 'Student name placeholder', detail: 'CA student · testimonial placeholder', image: unsplashImage('photo-1580489944761-15a19d654956', 160, 160, 'faces') },
]

const galleryItems = [
  { title: 'Classroom moments', tone: 'gallery-caramel', shape: 'class', image: unsplashImage('photo-1509062522246-3755977927d7', 1000, 1300) },
  { title: 'Celebrating achievements', tone: 'gallery-gold', shape: 'award', image: unsplashImage('photo-1523580494863-6f3031224c94', 1000, 700) },
  { title: 'Learning together', tone: 'gallery-sand', shape: 'group', image: unsplashImage('photo-1522202176988-66273c2fd55f', 1000, 700) },
  { title: 'A day at the institute', tone: 'gallery-peach', shape: 'life', image: unsplashImage('photo-1523240795612-9a054b0db644', 1000, 700) },
  { title: 'Our achievers', tone: 'gallery-rose', shape: 'topper', image: unsplashImage('photo-1517486808906-6ca8b3f04846', 1000, 700) },
]

function ArrowIcon({ diagonal = false }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
      {diagonal ? <path d="M7 17 17 7M7 7h10v10" /> : <path d="M4.5 12h14m-6-6 6 6-6 6" />}
    </svg>
  )
}

function Icon({ name }) {
  const paths = {
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h7" /></>,
    target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
    people: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    chat: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    star: <><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" /></>,
    phone: <><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.7L7.7 9.7a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 1.7-.6l3 .5a2 2 0 0 1 1.7 2.6z" /></>,
    pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    chevron: <><path d="m9 18 6-6-6-6" /></>,
  }
  return <svg className="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.star}</svg>
}

function ScrollToTop({ paused }) {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (paused) return undefined
    const frame = window.requestAnimationFrame(() => {
      if (hash) scrollToSection(hash.slice(1))
      else scrollToTop()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [pathname, hash, paused])
  return null
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [active, setActive] = useState('home')
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const sectionIds = ['home', 'courses', 'results', 'faculty', 'life', 'awards', 'contact']
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean)
    if (!sections.length) return undefined
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (visible) setActive(visible.target.id)
    }, { rootMargin: '-24% 0px -58% 0px', threshold: [0, 0.15, 0.35] })
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [location.pathname])

  const goTo = (id) => (event) => {
    event.preventDefault()
    setMenuOpen(false)
    if (location.pathname === '/' && location.hash === `#${id}`) {
      scrollToSection(id)
      return
    }
    navigate(`/#${id}`, { replace: location.pathname === '/' })
  }

  const links = [
    { label: 'Home', id: 'home' },
    { label: 'Courses', id: 'courses' },
    { label: 'Results', id: 'results', route: '/results' },
    { label: 'Faculty', id: 'faculty' },
    { label: 'Life@PC', id: 'life' },
    { label: 'Awards', id: 'awards' },
    { label: 'Contact', id: 'contact' },
  ]

  return (
    <header className={`site-header ${scrolled || menuOpen ? 'is-scrolled' : ''} ${menuOpen ? 'is-menu-open' : ''}`}>
      <div className="nav-wrap">
        <Link className="brand" to="/" aria-label="Dr Santosh Rai Institute (PC) home" onClick={() => setMenuOpen(false)}>
          <img className="brand-mark" src="/pc-brand-mark.png" alt="" width="56" height="28" />
          <span className="brand-copy"><strong>Dr Santosh Rai</strong><small>Institute · PC Bhilai</small></span>
        </Link>
        <button className="menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <nav className={`main-nav ${menuOpen ? 'menu-open' : ''}`} aria-label="Main navigation">
          <div className="nav-links">
            {links.map((link) => link.route
              ? <Link key={link.id} to={link.route} className={location.pathname === link.route ? 'active' : ''} onClick={() => setMenuOpen(false)}>{link.label}</Link>
              : <a key={link.id} href={`/#${link.id}`} className={active === link.id && location.pathname === '/' ? 'active' : ''} onClick={goTo(link.id)}>{link.label}</a>)}
          </div>
          <a className="button button-primary nav-cta" href="/#contact" onClick={goTo('contact')}>Book a free demo <ArrowIcon /></a>
        </nav>
      </div>
    </header>
  )
}

function SectionHeading({ eyebrow, title, highlight, text, centered = false, light = false }) {
  return (
    <div className={`section-heading ${centered ? 'is-centered' : ''} ${light ? 'is-light' : ''}`}>
      <span className="eyebrow">{eyebrow}</span>
      <h2>{title} {highlight && <span>{highlight}</span>}</h2>
      {text && <p>{text}</p>}
    </div>
  )
}

function Hero({ introReady }) {
  return (
    <section className={`hero-section ${introReady ? 'intro-ready' : ''}`} id="home" data-bg="dark">
      <div className="hero-grid">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="kicker-dot" /> A learning home for future professionals</div>
          <h1 className="hero-title"><span>Your CA, CMA</span><span>&amp; CS journey</span><span className="accent-line">starts in Bhilai.</span></h1>
          <p className="hero-description">Expert faculty, structured batches and the right support to help you move forward with confidence.</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#contact">Book a free demo class <ArrowIcon /></a>
            <Link className="button button-outline" to="/results">See our results <ArrowIcon /></Link>
          </div>
          <div className="hero-community">
            <div className="avatar-stack" aria-hidden="true"><span>PC</span><span>CA</span><span>CS</span><span>+</span></div>
            <span>Join <strong>1,000+ students</strong><small>Student count placeholder</small></span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-photo">
            <img src={unsplashImage('photo-1509062522246-3755977927d7', 1000, 1200)} alt="Illustrative classroom photo, not a class at Dr Santosh Rai Institute" width="1000" height="1200" fetchPriority="high" decoding="async" />
            <span className="photo-tag"><span className="photo-tag-dot" /> Illustrative classroom photo</span>
            <div className="photo-caption"><small>YOUR NEXT CHAPTER</small><strong>Starts here.</strong></div>
            <div className="photo-sun" />
          </div>
          <div className="achievement-chip chip-one"><span className="chip-icon"><Icon name="star" /></span><span><strong>AIR 12 · CMA Final</strong><small>Achievement placeholder</small></span></div>
          <div className="achievement-chip chip-two"><span className="chip-check"><Icon name="check" /></span><span><strong>Top scorer</strong><small>Student result placeholder</small></span></div>
          <div className="visual-note">Focused learning. Real progress.</div>
        </div>
      </div>
      <a className="news-banner" href="https://www.pcbhilai.com/ctsResult/" target="_blank" rel="noreferrer">
        <span className="news-label"><span /> LATEST NEWS</span><span>CTS 2026 results are out — check yours</span><ArrowIcon diagonal />
      </a>
    </section>
  )
}

function Stats() {
  const [counts, setCounts] = useState([0, 0, 0, 0])
  const ref = useRef(null)
  useEffect(() => {
    const node = ref.current
    if (!node) return undefined
    let frame
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        const targets = [1000, 50, 15, 85]
        const start = performance.now()
        const animate = (now) => {
          const progress = Math.min((now - start) / 1100, 1)
          const eased = 1 - (1 - progress) ** 3
          setCounts(targets.map((target) => Math.round(target * eased)))
          if (progress < 1) frame = requestAnimationFrame(animate)
        }
        frame = requestAnimationFrame(animate)
        observer.disconnect()
      }
    }, { threshold: 0.35 })
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  const stats = [
    { value: 1000, suffix: '+', label: 'Students taught', note: 'Placeholder figure' },
    { value: 50, suffix: '+', label: 'Toppers & achievers', note: 'Placeholder figure' },
    { value: 15, suffix: '+', label: 'Years of guidance', note: 'Placeholder figure' },
    { value: 85, suffix: '%', label: 'Success rate', note: 'Placeholder figure' },
  ]
  return <section className="stats-strip" ref={ref} aria-label="Institute at a glance" data-bg="light">
    {stats.map((stat, index) => <div className="stat-item" key={stat.label}><strong>{counts[index]}<span>{stat.suffix}</span></strong><span>{stat.label}</span><small>{stat.note}</small></div>)}
  </section>
}

function CoursesSection() {
  const [selected, setSelected] = useState('CMA')
  const courseNames = Object.keys(courses)
  const handleCourseKeyDown = (event, index) => {
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % courseNames.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + courseNames.length) % courseNames.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = courseNames.length - 1
    else return
    event.preventDefault()
    setSelected(courseNames[nextIndex])
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[nextIndex]?.focus()
  }
  return (
    <section className="section courses-section" id="courses" data-bg="light">
      <div className="container">
        <SectionHeading eyebrow="Find your path" title="Courses built around" highlight="your next step." text="A clear path from your first class to your next exam. Choose a course to explore the levels." />
        <div className="course-switcher" role="tablist" aria-label="Choose a professional course">
          {courseNames.map((course, index) => <button key={course} type="button" role="tab" aria-selected={selected === course} className={selected === course ? 'selected' : ''} onKeyDown={(event) => handleCourseKeyDown(event, index)} onClick={() => setSelected(course)}>{course}</button>)}
        </div>
        <div className="course-grid" role="tabpanel">
          {courses[selected].map((course, index) => <article className={`course-card ${index === 1 ? 'course-card-featured' : ''}`} key={course.level}>
            <div className="course-card-top"><span className={`course-mark course-${selected.toLowerCase()}`}>{selected}</span><span className="card-index">0{index + 1}</span></div>
            <h3>{selected} <span>{course.level}</span></h3>
            <p>{course.description}</p>
            <div className="course-meta"><span><small>DURATION</small>{course.duration}</span><span><small>BATCH TYPE</small>{course.type}</span></div>
            <a className="text-link" href="#contact">Enquire about this course <ArrowIcon /></a>
          </article>)}
        </div>
      </div>
    </section>
  )
}

function ResultFilters({ course, setCourse, level, setLevel, year, setYear, compact = false }) {
  const levels = [...new Set(archive.filter((item) => course === 'All' || item.course === course).map((item) => item.level))]
  const years = [...new Set(archive.filter((item) => (course === 'All' || item.course === course) && (level === 'All' || item.level === level)).map((item) => item.session.split(' ')[1]))].sort((a, b) => Number(b) - Number(a))
  return <div className={`result-filters ${compact ? 'compact-filters' : ''}`}>
    <label>Course<select value={course} onChange={(event) => { setCourse(event.target.value); setLevel('All'); setYear('All') }}><option>All</option><option>CMA</option><option>CA</option><option>CS</option></select></label>
    <label>Level<select value={level} onChange={(event) => { setLevel(event.target.value); setYear('All') }}><option>All</option>{levels.map((item) => <option key={item}>{item}</option>)}</select></label>
    <label>Year<select value={year} onChange={(event) => setYear(event.target.value)}><option>All</option>{years.map((item) => <option key={item}>{item}</option>)}</select></label>
  </div>
}

function ResultsContent({ full = false }) {
  const [course, setCourse] = useState('All')
  const [level, setLevel] = useState('All')
  const [year, setYear] = useState('All')
  const [selectedArchive, setSelectedArchive] = useState('')
  const filteredArchive = useMemo(() => archive.filter((item) =>
    (course === 'All' || item.course === course) &&
    (level === 'All' || item.level === level) &&
    (year === 'All' || item.session.endsWith(year))), [course, level, year])
  const filteredToppers = useMemo(() => topperHighlights.filter((person) =>
    (course === 'All' || person.course === course) &&
    (level === 'All' || person.level === level) &&
    (year === 'All' || person.session.endsWith(year))), [course, level, year])

  return (
    <section className={`section results-section ${full ? 'results-page-section' : ''}`} id={full ? undefined : 'results'} data-bg="quiet">
      <div className="container">
        <div className="results-heading-row">
          <SectionHeading eyebrow="Progress worth celebrating" title="The work shows." highlight="The results do too." text="Explore the institute’s result archive and student achievements. Historical sessions are listed as provided." />
          {!full && <Link className="button button-dark" to="/results">Explore all results <ArrowIcon /></Link>}
        </div>
        <ResultFilters {...{ course, setCourse, level, setLevel, year, setYear }} />
        <div className="topper-section-label"><span className="eyebrow">OUR TOPPERS</span><p>Meet the students behind the milestones.</p></div>
        <TopperGallery items={filteredToppers} />
        <div className="archive-heading"><div><span className="eyebrow">PAST EXAM SESSIONS</span><h3>Results archive</h3></div><span>{filteredArchive.length} {filteredArchive.length === 1 ? 'session' : 'sessions'}</span></div>
        <div className="archive-list">
          {filteredArchive.length ? filteredArchive.map((item) => {
            const key = `${item.course}-${item.level}-${item.session}`
            return <button type="button" key={key} className={`archive-row ${selectedArchive === key ? 'archive-selected' : ''}`} onClick={() => setSelectedArchive(selectedArchive === key ? '' : key)} aria-expanded={selectedArchive === key}>
              <span className={`course-mark course-${item.course.toLowerCase()}`}>{item.course}</span><strong>{item.course} {item.level} <span>· {item.session}</span></strong><span className="archive-arrow"><ArrowIcon diagonal /></span>
              {selectedArchive === key && <span className="archive-disclosure">Official score details for this session are a content placeholder. Please confirm availability with the institute before publishing.</span>}
            </button>
          }) : <div className="empty-state">No archive sessions match these filters. Try broadening your search.</div>}
        </div>
      </div>
    </section>
  )
}

function FacultySection() {
  const [expanded, setExpanded] = useState(null)
  return <section className="section faculty-section" id="faculty" data-bg="light">
    <div className="container">
      <SectionHeading eyebrow="People who move you forward" title="Meet the people" highlight="in your corner." text="Experienced mentors make a big difference. Meet the faculty behind your progress." />
      <div className="faculty-grid">{faculty.map((person, index) => <article className={`faculty-card ${expanded === index ? 'faculty-expanded' : ''}`} key={`${person.subject}-${index}`} onMouseEnter={() => setExpanded(index)} onMouseLeave={() => setExpanded(null)}>
        <button className="faculty-photo" type="button" aria-label={`More about ${person.subject} faculty; illustrative stock photo`} aria-expanded={expanded === index} onClick={() => setExpanded(expanded === index ? null : index)}><img src={person.image} alt="" width="700" height="930" loading="lazy" decoding="async" /><span className="faculty-photo-note">Illustrative stock photo</span><span className="faculty-photo-index">0{index + 1}</span></button>
        <div className="faculty-copy"><span>{person.subject}</span><h3>{person.name}</h3><p className="faculty-bio">{person.bio}</p></div>
      </article>)}</div>
    </div>
  </section>
}

function Benefits() {
  const items = [
    { icon: 'book', title: 'Experienced faculty', text: 'Learn concepts with teachers who understand the exam journey.' },
    { icon: 'target', title: 'Focused test series', text: 'Build confidence with practice that keeps your preparation on track.' },
    { icon: 'chat', title: 'Doubt-clearing support', text: 'Get your questions answered in a supportive learning environment.' },
    { icon: 'people', title: 'Small, focused batches', text: 'More room to participate, ask questions and stay engaged.' },
    { icon: 'check', title: 'Structured study material', text: 'Use clear course plans and resources to guide your revision.' },
    { icon: 'star', title: 'Personal mentoring', text: 'Get encouragement and guidance through every stage of your course.' },
  ]
  return <section className="benefits-section" id="benefits" data-bg="dark">
    <div className="container benefits-layout"><div><SectionHeading eyebrow="The PC difference" title="More than a class." highlight="A community." text="You bring the ambition. We bring the structure, support and people to help you keep going." /><a className="button button-primary" href="#contact">Find your next step <ArrowIcon /></a></div>
      <div className="benefit-grid">{items.map((item, index) => <article className="benefit-card" key={item.title}><span className="benefit-icon"><Icon name={item.icon} /></span><span className="benefit-number">0{index + 1}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
    </div>
  </section>
}

function Testimonials() {
  const [index, setIndex] = useState(0)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const startX = useRef(null)
  const change = (next) => setIndex((next + testimonials.length) % testimonials.length)
  useEffect(() => {
    if (isHovered || isFocused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % testimonials.length)
    }, 1500)
    return () => window.clearInterval(timer)
  }, [isHovered, isFocused])

  return <section className="section testimonial-section" id="testimonials" data-bg="light">
    <div className="container testimonial-layout" onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)} onPointerDown={() => setIsFocused(false)} onFocus={(event) => setIsFocused(event.target.matches(':focus-visible'))} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false) }}>
      <div><SectionHeading eyebrow="Voices from our community" title="The journey is yours." highlight="You’re not alone." text="Every student’s path is different. Here are a few words from our learning community." />
        <div className="carousel-controls"><button type="button" aria-label="Previous testimonial" onClick={() => change(index - 1)}><ArrowIcon /></button><div className="carousel-dots">{testimonials.map((item, dot) => <button key={item.name + dot} type="button" aria-label={`Show testimonial ${dot + 1}`} aria-current={index === dot} onClick={() => setIndex(dot)} />)}</div><button type="button" aria-label="Next testimonial" onClick={() => change(index + 1)}><ArrowIcon /></button></div>
      </div>
      <div className="testimonial-card" role="group" aria-roledescription="slide" aria-label={`Testimonial ${index + 1} of ${testimonials.length}`} tabIndex="0" onKeyDown={(event) => { if (event.key === 'ArrowRight') change(index + 1); if (event.key === 'ArrowLeft') change(index - 1) }} onTouchStart={(event) => { startX.current = event.touches[0].clientX }} onTouchEnd={(event) => { if (startX.current !== null && Math.abs(event.changedTouches[0].clientX - startX.current) > 40) change(index + (event.changedTouches[0].clientX < startX.current ? 1 : -1)); startX.current = null }}>
        <div className="testimonial-copy" key={index}><span className="quote-mark">“</span><p className="quote-text">{testimonials[index].quote}</p><div className="quote-person"><span className="quote-avatar"><img src={testimonials[index].image} alt="" width="160" height="160" loading="lazy" decoding="async" /></span><span><strong>{testimonials[index].name}</strong><small>{testimonials[index].detail} · illustrative stock photo</small></span><span className="quote-stars" aria-label="5 out of 5 stars">★★★★★</span></div></div><span className="quote-index">0{index + 1}<i> / 0{testimonials.length}</i></span>
      </div>
    </div>
  </section>
}

function Gallery() {
  const [lightbox, setLightbox] = useState(null)
  const closeRef = useRef(null)
  const triggerRef = useRef(null)
  const closeLightbox = () => {
    setLightbox(null)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }
  useEffect(() => {
    if (lightbox === null) return undefined
    closeRef.current?.focus()
    const onKey = (event) => {
      if (event.key === 'Escape') closeLightbox()
      if (event.key === 'ArrowRight') setLightbox((current) => (current + 1) % galleryItems.length)
      if (event.key === 'ArrowLeft') setLightbox((current) => (current - 1 + galleryItems.length) % galleryItems.length)
      if (event.key === 'Tab') {
        const buttons = [...document.querySelectorAll('.lightbox button')]
        const first = buttons[0]
        const last = buttons[buttons.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox])
  return <>
    <section className="section gallery-section" id="life" data-bg="quiet">
      <div className="container">
        <SectionHeading eyebrow="Life at Dr Santosh Rai Institute" title="Big goals. Good people." highlight="Real moments." text="A glimpse of the learning, friendships and milestones at the institute." />
        <div className="gallery-grid">{galleryItems.map((item, index) => <button type="button" className={`gallery-tile ${item.tone} gallery-shape-${item.shape}`} key={item.title} onClick={(event) => { triggerRef.current = event.currentTarget; setLightbox(index) }} aria-label={`View ${item.title}; illustrative stock photo`}>
          <img className="gallery-image" src={item.image} alt="" width="1000" height="700" loading="lazy" decoding="async" /><span className="gallery-label">{item.title}<ArrowIcon diagonal /></span>
        </button>)}</div>
        <p className="gallery-caption">Representative Unsplash photos for this demo; replace them with real institute images before publishing.</p>
      </div>
    </section>
    {lightbox !== null && <div className="lightbox" role="dialog" aria-modal="true" aria-label={galleryItems[lightbox].title} onMouseDown={(event) => { if (event.target === event.currentTarget) closeLightbox() }}>
      <button className="lightbox-close" type="button" ref={closeRef} onClick={closeLightbox} aria-label="Close gallery"><Icon name="close" /></button>
      <button className="lightbox-nav lightbox-prev" type="button" onClick={() => setLightbox((lightbox - 1 + galleryItems.length) % galleryItems.length)} aria-label="Previous photo"><ArrowIcon /></button>
      <div className={`lightbox-art ${galleryItems[lightbox].tone}`}><img src={galleryItems[lightbox].image} alt="" width="1000" height="700" decoding="async" /><span>Illustrative stock photo</span><span>{galleryItems[lightbox].title}</span></div>
      <button className="lightbox-nav lightbox-next" type="button" onClick={() => setLightbox((lightbox + 1) % galleryItems.length)} aria-label="Next photo"><ArrowIcon /></button>
    </div>}
  </>
}

function Awards() {
  const awards = ['Academic excellence', 'Student achievement', 'Learning community']
  return <section className="awards-section" id="awards" data-bg="dark"><div className="container awards-layout"><div><span className="eyebrow">Milestones & recognition</span><h2>Every milestone<br />deserves its moment.</h2><p>Awards and recognition details will be added after verification.</p></div><div className="award-list">{awards.map((award, index) => <div className="award-row" key={award}><span className="award-star"><Icon name="star" /></span><strong>{award}</strong><span>Placeholder award {index + 1}</span></div>)}</div></div></section>
}

function Contact() {
  const [values, setValues] = useState({ name: '', phone: '', course: '', message: '' })
  const [errors, setErrors] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const update = (event) => {
    setValues({ ...values, [event.target.name]: event.target.value })
    setErrors({ ...errors, [event.target.name]: '' })
    setSubmitted(false)
  }
  const submit = (event) => {
    event.preventDefault()
    const next = {}
    if (values.name.trim().length < 2) next.name = 'Please enter your name.'
    if (!/^[6-9]\d{9}$/.test(values.phone.replace(/\D/g, ''))) next.phone = 'Enter a valid 10-digit Indian mobile number.'
    if (!values.course) next.course = 'Choose a course you are interested in.'
    if (values.message.trim().length < 8) next.message = 'Please add a short message (at least 8 characters).'
    setErrors(next)
    if (Object.keys(next).length === 0) setSubmitted(true)
  }
  return <section className="contact-section" id="contact" data-bg="quiet"><div className="container contact-layout">
    <div className="contact-copy"><span className="eyebrow">Your next step starts here</span><h2>Let’s talk about<br />your <span>future.</span></h2><p>Have questions about a course or batch? Leave us a message and the PC team will be in touch.</p>
      <div className="contact-details"><a href="tel:+910000000000"><span><Icon name="phone" /></span><div><small>CALL US</small><strong>+91 00000 00000</strong><em>Phone placeholder</em></div></a><a href="mailto:hello@pcbhilai.com"><span><Icon name="mail" /></span><div><small>EMAIL US</small><strong>hello@pcbhilai.com</strong><em>Email placeholder</em></div></a><div><span><Icon name="pin" /></span><div><small>VISIT US</small><strong>Bhilai, Chhattisgarh</strong><em>Full address placeholder</em></div></div></div>
      <div className="map-placeholder"><span className="map-grid" /><span className="map-pin"><Icon name="pin" /></span><span className="map-label">Dr Santosh Rai Institute · Map placeholder</span></div>
    </div>
    <form className="contact-form" onSubmit={submit} noValidate data-bg="quiet">
      <span className="eyebrow">ENQUIRE WITH US</span><h3>Book your free demo.</h3><p>Share a few details and we’ll help you find the right next step.</p>
      {submitted && <div className="form-success" role="status">Thanks, {values.name.trim()}! Your enquiry is ready. Connect with the PC team to confirm your demo booking.</div>}
      <label htmlFor="contact-name">Your name</label><input id="contact-name" name="name" value={values.name} onChange={update} placeholder="e.g. Ananya Sharma" aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'name-error' : undefined} />{errors.name && <span className="field-error" id="name-error">{errors.name}</span>}
      <label htmlFor="contact-phone">Phone number</label><input id="contact-phone" name="phone" type="tel" inputMode="numeric" value={values.phone} onChange={update} placeholder="10-digit mobile number" aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'phone-error' : undefined} />{errors.phone && <span className="field-error" id="phone-error">{errors.phone}</span>}
      <label htmlFor="contact-course">Course interested in</label><select id="contact-course" name="course" value={values.course} onChange={update} aria-invalid={Boolean(errors.course)} aria-describedby={errors.course ? 'course-error' : undefined}><option value="">Select a course</option><option>CMA</option><option>CA</option><option>CS</option><option>Not sure yet</option></select>{errors.course && <span className="field-error" id="course-error">{errors.course}</span>}
      <label htmlFor="contact-message">Your message</label><textarea id="contact-message" name="message" rows="3" value={values.message} onChange={update} placeholder="Tell us what you’d like to know..." aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? 'message-error' : undefined} />{errors.message && <span className="field-error" id="message-error">{errors.message}</span>}
      <button className="button button-primary form-submit" type="submit">Request a call back <ArrowIcon /></button><small className="privacy-note">Your details are only for responding to your enquiry.</small>
    </form>
  </div></section>
}

function Footer() {
  const [year] = useState(() => new Date().getFullYear())
  return <footer className="site-footer"><div className="container footer-main">
    <div className="footer-brand"><Link className="brand" to="/"><img className="brand-mark" src="/pc-brand-mark.png" alt="" width="56" height="28" /><span className="brand-copy"><strong>Dr Santosh Rai</strong><small>Institute · PC Bhilai</small></span></Link><p>Supporting ambitious learners on their CA, CMA and CS journey.</p><div className="social-links"><a href="https://www.instagram.com/" aria-label="Instagram" target="_blank" rel="noreferrer">ig</a><a href="https://www.facebook.com/" aria-label="Facebook" target="_blank" rel="noreferrer">f</a><a href="https://www.youtube.com/" aria-label="YouTube" target="_blank" rel="noreferrer">yt</a></div></div>
    <div className="footer-links"><h3>Explore</h3><a href="/#courses">Courses</a><Link to="/results">Results</Link><a href="/#faculty">Faculty</a><a href="/#life">Life@PC</a></div>
    <div className="footer-links"><h3>Courses</h3><a href="/#courses">CMA Foundation</a><a href="/#courses">CA Inter</a><a href="/#courses">CS Executive</a><a href="/#contact">Book a demo</a></div>
    <div className="footer-contact"><h3>Find your way</h3><span>Bhilai, Chhattisgarh, India</span><a href="tel:+910000000000">+91 00000 00000</a><small>Contact details are placeholders</small><a className="footer-whatsapp" href="https://wa.me/910000000000" target="_blank" rel="noreferrer">Chat on WhatsApp <ArrowIcon diagonal /></a></div>
  </div><div className="container footer-bottom"><span>© {year} Dr Santosh Rai Institute (PC). All rights reserved.</span><span>Made for learners, in Bhilai.</span></div></footer>
}

function StickyMobileActions() {
  return <div className="mobile-action-bar"><a href="tel:+910000000000"><Icon name="phone" /> Call</a><a href="/#contact"><Icon name="chat" /> Enquire now <ArrowIcon /></a></div>
}

function IntroOverlay({ onComplete }) {
  const overlayRef = useRef(null)
  const bookRef = useRef(null)
  const coverRef = useRef(null)
  const pagesRef = useRef([])
  const skipButtonRef = useRef(null)
  const timelineRef = useRef(null)
  const completedRef = useRef(false)

  const finish = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    timelineRef.current?.kill()
    onComplete()
  }, [onComplete])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previousDocumentOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    skipButtonRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.documentElement.style.overflow = previousDocumentOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [finish])

  useGSAP(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timeline = gsap.timeline({
      onComplete: finish,
      defaults: { overwrite: 'auto' },
    })
    timelineRef.current = timeline

    if (reducedMotion) {
      timeline.fromTo(bookRef.current, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power1.out' })
      timeline.to(overlayRef.current, { opacity: 0, duration: 0.24, ease: 'power1.out' }, 0.12)
      return () => timeline.kill()
    }

    gsap.set(bookRef.current, { opacity: 0, scale: 0.82 })
    gsap.set([coverRef.current, ...pagesRef.current], { rotateY: 0 })
    timeline.to(bookRef.current, { opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' }, 0)
    timeline.to(coverRef.current, { rotateY: -165, duration: 0.8, ease: 'power2.inOut' }, 0.8)
    timeline.to(pagesRef.current, { rotateY: -165, duration: 0.7, stagger: 0.2, ease: 'power2.inOut' }, 1.2)
    timeline.to(bookRef.current, { scale: 7.2, duration: 0.8, ease: 'power2.in' }, 1.7)
    timeline.to(overlayRef.current, { opacity: 0, duration: 0.8, ease: 'power1.inOut' }, 1.7)
    return () => timeline.kill()
  }, { scope: overlayRef, dependencies: [finish], revertOnUpdate: true })

  return (
    <div
      className="intro-overlay"
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Dr Santosh Rai Institute (PC) welcome"
      onClick={finish}
    >
      <button className="intro-skip" type="button" ref={skipButtonRef} onClick={finish}>Skip intro <span aria-hidden="true">↗</span></button>
      <div className="intro-center" aria-hidden="true">
        <div className="intro-book-scene">
          <div className="intro-book-shadow" />
          <div className="intro-book" ref={bookRef}>
            <div className="book-back-cover" />
            <div className="book-page-block" />
            {['one', 'two'].map((page, index) => (
              <div
                className={`book-page book-page-${page}`}
                key={page}
                ref={(element) => { pagesRef.current[index] = element }}
              >
                <div className="page-face page-face-front"><span className="page-rule" /><span className="page-rule page-rule-short" /><span className="page-corner" /></div>
                <div className="page-face page-face-back"><span className="page-rule" /><span className="page-rule page-rule-short" /><span className="page-corner" /></div>
              </div>
            ))}
            <div className="book-front-cover" ref={coverRef}>
              <div className="cover-face cover-face-front">
                <span className="cover-mark">P<span>C</span></span>
                <span className="cover-title">Dr Santosh Rai<br />Institute (PC)</span>
                <span className="cover-location">B H I L A I</span>
                <span className="cover-light" />
              </div>
              <div className="cover-face cover-face-back"><span>LEARN · GROW · ACHIEVE</span></div>
            </div>
            <div className="book-spine"><span>PC · BHILAI</span></div>
          </div>
        </div>
      </div>
      <p className="intro-caption">Your next chapter starts here.</p>
    </div>
  )
}

function HomePage({ introReady }) {
  return <main><Hero introReady={introReady} /><Stats /><CoursesSection /><ResultsContent /><FacultySection /><Benefits /><Testimonials /><Gallery /><Awards /><Contact /></main>
}

function ResultsPage() {
  return <main className="results-page">  <div className="results-page-hero" data-bg="dark"><div className="container"><span className="eyebrow">A record of effort & achievement</span><h1>PC results.<br /><span>Every step counts.</span></h1><p>Explore achievements and past exam sessions across CMA, CA and CS. All topper details marked as placeholders require verification.</p><Link className="button button-primary" to="/#contact">Talk to our team <ArrowIcon /></Link><span className="results-orbit orbit-one" /><span className="results-orbit orbit-two" /></div></div><ResultsContent full /></main>
}

function AppFrame() {
  const location = useLocation()
  const [introDismissed, setIntroDismissed] = useState(false)
  const shouldPlayIntro = location.pathname === '/' &&
    (!location.hash || location.hash === '#home')
  const introVisible = shouldPlayIntro &&
    !introDismissed &&
    sessionStorage.getItem('pcb-intro-played') !== 'true'

  useEffect(() => {
    if (introVisible) sessionStorage.setItem('pcb-intro-played', 'true')
  }, [introVisible])

  const finishIntro = useCallback(() => setIntroDismissed(true), [])

  return <>
    {!introVisible && <Suspense fallback={null}><BackgroundScene /></Suspense>}
    <div className="site-content" inert={introVisible} aria-hidden={introVisible}>
      <ScrollToTop paused={introVisible} />
      <Header />
      <Routes>
        <Route path="/" element={<HomePage introReady={!introVisible} />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="*" element={<HomePage introReady={!introVisible} />} />
      </Routes>
      <Footer />
      <StickyMobileActions />
      <ChatWidget />
    </div>
    {introVisible && location.pathname === '/' && <IntroOverlay onComplete={finishIntro} />}
  </>
}

function AppLayout() {
  return <BrowserRouter>
    <AppFrame />
  </BrowserRouter>
}

export default AppLayout
