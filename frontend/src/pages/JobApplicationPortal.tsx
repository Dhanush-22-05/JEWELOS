import React, { useState, useEffect, useRef } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import {
  Briefcase,
  Building2,
  MapPin,
  Clock,
  Award,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Phone,
  Mail,
  User,
  Check,
  Calendar,
  DollarSign,
  GraduationCap,
  Sparkles,
} from 'lucide-react'
import { hrApi, type RecruitmentJobItem } from '@/api/hrApi'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function JobApplicationPortal() {
  const { jobId: routeJobId } = useParams<{ jobId: string }>()
  const [searchParams] = useSearchParams()
  const queryJobId = searchParams.get('jobId')
  const initialJobId = routeJobId || queryJobId || ''

  const [activeJobId, setActiveJobId] = useState<string>(initialJobId)
  const [job, setJob] = useState<RecruitmentJobItem | null>(null)
  const [availableJobs, setAvailableJobs] = useState<RecruitmentJobItem[]>([])
  const [loadingJob, setLoadingJob] = useState<boolean>(true)
  const [jobError, setJobError] = useState<string | null>(null)

  // Basic Contact Fields
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [currentRole, setCurrentRole] = useState('')

  // Job Opening Specific Fields (collected from requirements entered during "Post Opening")
  const [totalExperience, setTotalExperience] = useState('')
  const [currentCity, setCurrentCity] = useState('')
  const [willingToRelocate, setWillingToRelocate] = useState('Yes, ready to work on-site at job location')
  const [noticePeriod, setNoticePeriod] = useState('Immediate (within 3 days)')
  const [expectedSalary, setExpectedSalary] = useState('')
  const [highestQualification, setHighestQualification] = useState('Diploma / ITI in Jewellery & Gemology')
  const [skillsMatch, setSkillsMatch] = useState('')
  const [portfolioUrl, setPortfolioUrl] = useState('')
  const [coverNote, setCoverNote] = useState('')

  // Resume File
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [resumeError, setResumeError] = useState<string | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedCandidate, setSubmittedCandidate] = useState<any | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  // Fetch job or list of jobs
  useEffect(() => {
    let isMounted = true
    async function loadData() {
      setLoadingJob(true)
      setJobError(null)

      try {
        if (activeJobId) {
          const jobData = await hrApi.getPublicJobDetails(activeJobId)
          if (isMounted) {
            setJob(jobData)
            if (jobData.location || jobData.branch?.name) {
              setWillingToRelocate(`Yes, ready to work on-site at ${jobData.location || jobData.branch?.name}`)
            }
          }
        } else {
          const list = await hrApi.getPublicJobs()
          if (isMounted) {
            setAvailableJobs(list)
            if (list.length === 1) {
              setActiveJobId(list[0].id)
              setJob(list[0])
              if (list[0].location || list[0].branch?.name) {
                setWillingToRelocate(`Yes, ready to work on-site at ${list[0].location || list[0].branch?.name}`)
              }
            }
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setJobError(err.message || 'Unable to load job details. This position may no longer be available.')
          try {
            const list = await hrApi.getPublicJobs()
            if (isMounted) setAvailableJobs(list)
          } catch {
            // ignore
          }
        }
      } finally {
        if (isMounted) setLoadingJob(false)
      }
    }

    loadData()
    return () => {
      isMounted = false
    }
  }, [activeJobId])

  // Resume File Selection & Magic Bytes Validation
  const handleFileChange = async (file: File | undefined | null) => {
    setResumeError(null)
    if (!file) return

    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase()
    if (!['.pdf', '.doc', '.docx'].includes(ext)) {
      setResumeError('Unsupported file type. Please upload a PDF, DOC, or DOCX document.')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setResumeError('File size exceeds the 5 MB limit. Please select a smaller resume.')
      return
    }

    // Client-side magic bytes validation
    try {
      const buffer = await file.slice(0, 8).arrayBuffer()
      const bytes = new Uint8Array(buffer)
      let isValidFormat = false

      if (ext === '.pdf') {
        // %PDF-
        isValidFormat = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
      } else if (ext === '.docx') {
        // PK.. (zip)
        isValidFormat = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
      } else if (ext === '.doc') {
        // OLE compound document (0xD0CF11E0)
        isValidFormat = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
      }

      if (!isValidFormat) {
        setResumeError('The uploaded file content does not match its extension. Please upload a valid document.')
        return
      }
    } catch {
      // Continue if buffer slicing fails in browser
    }

    setResumeFile(file)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      handleFileChange(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    if (!activeJobId && !job?.id) {
      setSubmitError('Please select a job opening to submit your application.')
      return
    }

    if (!name.trim()) {
      setSubmitError('Please enter your full name.')
      return
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email.trim())) {
      setSubmitError('Please enter a valid email address.')
      return
    }

    const cleanPhone = phone.replace(/[^0-9+]/g, '')
    if (cleanPhone.length < 10) {
      setSubmitError('Please enter a valid 10-digit phone number.')
      return
    }

    // Build structured questionnaire payload containing all fields collected related to the job posting
    const questionnairePayload = {
      totalExperience: totalExperience.trim() || 'Not specified',
      jobRequiredExperience: job?.experienceYears || 'Not specified',
      currentCity: currentCity.trim() || 'Not specified',
      jobLocation: job?.location || job?.branch?.name || 'Showroom/Workshop',
      workLocationAgreement: willingToRelocate,
      employmentTypeAgreement: `Available for ${job?.employmentType || 'FULL_TIME'}`,
      noticePeriod,
      expectedSalary: expectedSalary.trim() ? `₹${expectedSalary.trim()}` : 'Not specified',
      highestQualification,
      jobRequiredSkills: job?.requirements || '',
      candidateSkills: skillsMatch.trim() || 'Not specified',
      portfolioUrl: portfolioUrl.trim() || undefined,
      candidateNote: coverNote.trim() || undefined,
      submittedAt: new Date().toISOString(),
    }

    const formattedNotes = [
      `[Candidate Application Questionnaire]`,
      `• Relevant Experience: ${totalExperience || 'Not specified'} (Job Requirement: ${job?.experienceYears || 'N/A'})`,
      `• Current City: ${currentCity || 'Not specified'} (Job Location: ${job?.location || job?.branch?.name || 'Showroom/Workshop'})`,
      `• Work Location Agreement: ${willingToRelocate}`,
      `• Notice Period / Availability: ${noticePeriod}`,
      expectedSalary.trim() ? `• Expected Compensation: ₹${expectedSalary.trim()}` : null,
      highestQualification ? `• Highest Qualification: ${highestQualification}` : null,
      skillsMatch.trim() ? `• Skills Alignment: ${skillsMatch.trim()}` : null,
      coverNote.trim() ? `• Note to Hiring Team: ${coverNote.trim()}` : null,
      `• Questionnaire JSON: ${JSON.stringify(questionnairePayload)}`,
    ]
      .filter(Boolean)
      .join('\n')

    try {
      setIsSubmitting(true)
      const res = await hrApi.applyForJobOnline({
        jobId: activeJobId || job?.id,
        name: name.trim(),
        email: email.trim(),
        phone: cleanPhone,
        currentRole: currentRole.trim() || undefined,
        skills: skillsMatch.trim() || job?.requirements || undefined,
        resumeUrl: portfolioUrl.trim() || undefined,
        resumeFile: resumeFile || undefined,
        interviewNotes: formattedNotes,
      })

      setSubmittedCandidate({
        ...res,
        questionnaire: questionnairePayload,
      })
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit application. Please check your information and try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-amber-500 selection:text-slate-950">
      {/* Header Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/70 backdrop-blur sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-400 flex items-center justify-center font-bold text-slate-950 text-lg shadow-lg shadow-amber-500/20">
              💎
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-100 tracking-wide text-base">JewelOS</span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  Careers & Candidate Form
                </span>
              </div>
              <p className="text-xs text-slate-400">Official Candidate Application Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-xs text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1"
            >
              Staff Login <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-4xl mx-auto px-4 py-8 w-full flex-1">
        {loadingJob ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
            <p className="text-sm">Loading job opening requirements...</p>
          </div>
        ) : submittedCandidate ? (
          /* Application Success Card */
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-8 text-center max-w-xl mx-auto shadow-2xl space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400 shadow-lg shadow-emerald-500/10">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <h2 className="text-2xl font-bold text-white mb-2">Application Received!</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Thank you, <strong className="text-white">{submittedCandidate.name}</strong>. Your candidate response for{' '}
                <strong className="text-amber-400">{job?.title || 'the position'}</strong> has been registered in the
                recruitment pipeline.
              </p>
            </div>

            <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-4 text-left text-xs space-y-2">
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <span className="text-slate-400">Application Reference ID:</span>
                <span className="font-mono text-amber-400 font-semibold">{submittedCandidate.id}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <span className="text-slate-400">Position Applied:</span>
                <span className="text-slate-200 font-medium">{job?.title}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <span className="text-slate-400">Experience Recorded:</span>
                <span className="text-emerald-400">{submittedCandidate.questionnaire?.totalExperience}</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/60 pb-2">
                <span className="text-slate-400">Notice Period:</span>
                <span className="text-slate-200">{submittedCandidate.questionnaire?.noticePeriod}</span>
              </div>
              {submittedCandidate.resumeFileName && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Attached Resume:</span>
                  <span className="text-emerald-400 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> {submittedCandidate.resumeFileName}
                  </span>
                </div>
              )}
            </div>

            <div className="text-xs text-slate-400 leading-relaxed bg-amber-500/5 border border-amber-500/15 rounded-lg p-3">
              💡 Our Human Resources recruitment team will review your qualifications against the position requirements.
              Selected candidates will be contacted for an initial screening and practical interview.
            </div>

            <div className="pt-2 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSubmittedCandidate(null)
                  setName('')
                  setEmail('')
                  setPhone('')
                  setCurrentRole('')
                  setTotalExperience('')
                  setCurrentCity('')
                  setSkillsMatch('')
                  setExpectedSalary('')
                  setPortfolioUrl('')
                  setCoverNote('')
                  setResumeFile(null)
                }}
                className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                Apply for Another Opening
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Job Requisition Card */}
            {job ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-md relative overflow-hidden">
                <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/25">
                        {job.openings} {job.openings === 1 ? 'Vacancy' : 'Vacancies'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                        {job.status}
                      </span>
                      {job.employmentType && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-slate-700">
                          {job.employmentType.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <h1 className="text-2xl font-bold text-white tracking-tight">{job.title}</h1>
                  </div>

                  {availableJobs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setJob(null)
                        setActiveJobId('')
                      }}
                      className="text-xs text-amber-400 hover:text-amber-300 transition-colors flex items-center gap-1 py-1 px-2.5 rounded bg-amber-500/10 border border-amber-500/20"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> View Other Openings
                    </button>
                  )}
                </div>

                {/* Job Meta Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-300 mb-5">
                  <div className="flex items-center gap-2 bg-slate-950/50 p-2.5 rounded-lg border border-slate-800/80">
                    <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Department</div>
                      <div className="font-medium text-slate-200">{job.department?.name || 'Jewellery Workshop'}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 bg-slate-950/50 p-2.5 rounded-lg border border-slate-800/80">
                    <Award className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Designation</div>
                      <div className="font-medium text-slate-200">{job.designation?.name || 'Specialist Role'}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 bg-slate-950/50 p-2.5 rounded-lg border border-slate-800/80">
                    <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Work Location</div>
                      <div className="font-medium text-slate-200">{job.location || job.branch?.name || 'Main Workshop'}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 bg-slate-950/50 p-2.5 rounded-lg border border-slate-800/80">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Experience Req.</div>
                      <div className="font-medium text-slate-200">{job.experienceYears || '1+ Years'}</div>
                    </div>
                  </div>
                </div>

                {/* Job Description & Requirements */}
                {job.jobDescription && (
                  <div className="mb-4">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                      Role Description & Responsibilities
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line bg-slate-950/30 p-3.5 rounded-lg border border-slate-800/60">
                      {job.jobDescription}
                    </p>
                  </div>
                )}

                {job.requirements && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Key Skills & Technical Requirements
                    </h3>
                    <div className="text-sm text-amber-300/90 leading-relaxed bg-amber-500/5 p-3.5 rounded-lg border border-amber-500/20">
                      {job.requirements}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Position Selector If No Job Specified */
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-md space-y-4">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-amber-400" />
                  <h2 className="text-lg font-bold text-white">Select a Position to Apply</h2>
                </div>
                <p className="text-xs text-slate-400">
                  Select an active job requisition below to load the matching questionnaire and application form.
                </p>

                {availableJobs.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-sm bg-slate-950/40 rounded-lg border border-slate-800">
                    There are currently no active job openings accepting public applications. Please check back later.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {availableJobs.map((j) => (
                      <div
                        key={j.id}
                        onClick={() => {
                          setActiveJobId(j.id)
                          setJob(j)
                        }}
                        className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                          activeJobId === j.id
                            ? 'border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                            : 'border-slate-800 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-1.5">
                          <h4 className="font-semibold text-sm text-white">{j.title}</h4>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            {j.openings} Openings
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 space-y-1">
                          <div>
                            {j.department?.name || 'HR'} · {j.branch?.name || 'Main Branch'}
                          </div>
                          {j.requirements && (
                            <div className="text-[11px] text-slate-500 line-clamp-1 truncate">
                              Skills: {j.requirements}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Candidate Application Questionnaire Form */}
            <form onSubmit={handleSubmit} className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-md space-y-6">
              <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <User className="w-5 h-5 text-amber-400" /> Candidate Application & Qualifications Form
                  </h2>
                  <p className="text-xs text-slate-400">
                    Please provide your background details matching the requirements entered for this opening.
                  </p>
                </div>
                {job && (
                  <span className="text-xs text-slate-400 hidden sm:inline">
                    Applying for: <strong className="text-amber-400">{job.title}</strong>
                  </span>
                )}
              </div>

              {submitError && (
                <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* SECTION 1: Personal Contact Info */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2 border-b border-slate-800/80 pb-1.5">
                  1. Contact Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Full Legal Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rameshwar Soni"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Email Address <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        placeholder="e.g. candidate@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Phone / Mobile Number <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        placeholder="e.g. +91 9876543210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Current City / Residential Area <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. Mumbai, Surat, Zaveri Bazaar"
                        value={currentCity}
                        onChange={(e) => setCurrentCity(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: Role & Experience Fit (Connected to Post Opening Fields) */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                  <span>2. Experience & Role Alignment</span>
                  {job?.experienceYears && (
                    <span className="text-[11px] font-normal text-slate-400">
                      Opening Requirement: <strong className="text-amber-300">{job.experienceYears}</strong>
                    </span>
                  )}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Total Relevant Experience <span className="text-rose-400">*</span>
                    </label>
                    <select
                      required
                      value={totalExperience}
                      onChange={(e) => setTotalExperience(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 transition-colors"
                    >
                      <option value="">Select your total experience...</option>
                      <option value="Fresher / < 1 Year">Fresher / &lt; 1 Year</option>
                      <option value="1 - 2 Years">1 - 2 Years (Junior Artisan / Staff)</option>
                      <option value="3 - 5 Years">3 - 5 Years (Mid-level Craftsman)</option>
                      <option value="5 - 8 Years">5 - 8 Years (Senior Specialist / Setter)</option>
                      <option value="8+ Years">8+ Years (Master Artisan / Supervisor)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Current / Most Recent Role
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="e.g. Master Goldsmith, Counter Sales"
                        value={currentRole}
                        onChange={(e) => setCurrentRole(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Highest Qualification / Certification
                    </label>
                    <div className="relative">
                      <GraduationCap className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={highestQualification}
                        onChange={(e) => setHighestQualification(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 transition-colors"
                      >
                        <option value="10th / Secondary School">10th / Secondary School</option>
                        <option value="12th / Higher Secondary">12th / Higher Secondary</option>
                        <option value="Diploma / ITI in Jewellery & Gemology">Diploma / ITI (Jewellery / Gemology)</option>
                        <option value="Graduate / Bachelor's Degree">Graduate / Bachelor's Degree</option>
                        <option value="B.Des / Jewellery Design Certified">B.Des / Jewellery Design Certified</option>
                        <option value="CAD Rhino / Matrix Certified">CAD Rhino / Matrix Certified</option>
                        <option value="Post-Graduate / Master's">Post-Graduate / Master's</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Expected Monthly Salary (₹ / Month)
                    </label>
                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="e.g. 35,000 / month"
                        value={expectedSalary}
                        onChange={(e) => setExpectedSalary(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 3: Location & Schedule Alignment (Connected to Post Opening Fields) */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                  <span>3. Work Location & Joining Availability</span>
                  <span className="text-[11px] font-normal text-slate-400">
                    Target Branch: <strong className="text-amber-300">{job?.branch?.name || job?.location || 'Main Showroom'}</strong>
                  </span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      On-site Work Location Agreement <span className="text-rose-400">*</span>
                    </label>
                    <select
                      value={willingToRelocate}
                      onChange={(e) => setWillingToRelocate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 transition-colors"
                    >
                      <option value={`Yes, ready to work on-site at ${job?.location || job?.branch?.name || 'this location'}`}>
                        Yes, ready to work on-site at {job?.location || job?.branch?.name || 'assigned facility'}
                      </option>
                      <option value="Already living locally near this branch">
                        Already living locally near this facility
                      </option>
                      <option value="Willing to relocate with company assistance">
                        Willing to relocate with notice
                      </option>
                      <option value="Looking for flexible / hybrid arrangements">
                        Looking for flexible / hybrid arrangements
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Notice Period / Joining Availability <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={noticePeriod}
                        onChange={(e) => setNoticePeriod(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 transition-colors"
                      >
                        <option value="Immediate (within 3 days)">Immediate (within 3 days)</option>
                        <option value="15 Days Notice">15 Days Notice</option>
                        <option value="30 Days Notice">30 Days Notice</option>
                        <option value="45 - 60 Days Notice">45 - 60 Days Notice</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 4: Skills Matching (Connected to job.requirements entered during Post Opening) */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                  <span>4. Skills Matching & Technical Competency</span>
                </h3>

                {job?.requirements && (
                  <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-3 text-xs text-amber-300/90 space-y-1">
                    <span className="font-semibold text-amber-400">Skills Specified in Job Requisition:</span>
                    <p className="text-slate-300">{job.requirements}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Your Practical Skills Matching This Role <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Describe your hands-on experience with the required jewelry skills (e.g., Hand fabrication, Diamond micro-setting, CAD Rhino, Quality check)..."
                    value={skillsMatch}
                    onChange={(e) => setSkillsMatch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Portfolio / LinkedIn / Work Photos Link (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="e.g. https://instagram.com/craft_portfolio or Google Drive link"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>
              </div>

              {/* SECTION 5: Resume Upload */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider border-b border-slate-800/80 pb-1.5">
                  5. Resume / CV Document
                </h3>

                {resumeFile ? (
                  <div className="flex items-center justify-between p-3.5 bg-slate-950 border border-emerald-500/30 rounded-xl">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="truncate">
                        <p className="text-xs font-medium text-slate-200 truncate">{resumeFile.name}</p>
                        <p className="text-[11px] text-slate-400">{formatFileSize(resumeFile.size)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResumeFile(null)
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-colors"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-amber-500 bg-amber-500/10'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-950'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      style={{ display: 'none' }}
                      onChange={(e) => handleFileChange(e.target.files?.[0])}
                    />
                    <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                    <p className="text-xs text-slate-300 font-medium">
                      Drag and drop your resume file here, or{' '}
                      <span className="text-amber-400 underline">Browse Files</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">Supported formats: PDF, DOC, DOCX (Max 5 MB)</p>
                  </div>
                )}

                {resumeError && <p className="text-xs text-rose-400 mt-1.5">{resumeError}</p>}
              </div>

              {/* SECTION 6: Candidate Statement / Pitch */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Brief Note to Hiring Team (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Share any additional details about your craftsmanship, certifications, or why you are excited to join JewelOS..."
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500 transition-colors resize-none"
                />
              </div>

              {/* Submit Action */}
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSubmitting || (!activeJobId && !job?.id)}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-bold text-xs tracking-wide shadow-lg shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Submitting Application...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" /> Submit Application
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-900/40 py-4 text-center text-xs text-slate-500">
        <div className="max-w-4xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} JewelOS ERP • Human Resources Management</span>
          <span className="text-[11px] text-slate-600">Enterprise Candidate Recruitment Portal</span>
        </div>
      </footer>
    </div>
  )
}
