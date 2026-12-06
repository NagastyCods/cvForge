/**
 * Sample CV so a new document looks finished in seconds.
 * Ghana-based example: the product's default payments market is Ghana,
 * and the content still reads as a normal international software CV.
 */

export function sampleContent() {
  return {
    personal: {
      fullName: 'Ama Mensah',
      headline: 'Software Engineer',
      email: 'ama.mensah@email.com',
      phone: '+233 24 555 0142',
      location: 'Accra, Ghana',
      linkedin: 'https://www.linkedin.com/in/amamenah',
      github: 'https://github.com/amamenah',
      portfolio: 'https://amamenah.dev',
      website: '',
    },
    summary:
      'Software engineer with 4 years building reliable web products for payments and education. Comfortable owning a feature from API to interface, writing clearly for non-engineers, and measuring the result. Looking for a product engineering role where shipping quality and mentoring juniors both count.',
    education: [
      {
        id: 'edu_ug',
        institution: 'University of Ghana',
        location: 'Accra, Ghana',
        degree: 'BSc Computer Science',
        gpa: '3.7/4.0',
        start: '2016-08',
        end: '2020-06',
        current: false,
        details: '',
      },
    ],
    skills: [
      { id: 'sk_lang', category: 'Languages', items: ['JavaScript', 'TypeScript', 'Python', 'SQL'] },
      { id: 'sk_fw', category: 'Frameworks', items: ['Node.js', 'Express', 'React'] },
      { id: 'sk_tools', category: 'Tools', items: ['Git', 'PostgreSQL', 'MongoDB', 'Docker'] },
      { id: 'sk_plat', category: 'Platforms', items: ['AWS', 'Paystack', 'GitHub Actions'] },
      { id: 'sk_soft', category: 'Soft Skills', items: ['Technical writing', 'Mentoring', 'Stakeholder updates'] },
    ],
    experience: [
      {
        id: 'exp_pay',
        title: 'Software Engineer',
        company: 'Kente Labs',
        location: 'Accra, Ghana',
        link: 'https://kentelabs.example',
        linkLabel: 'Website',
        start: '2022-03',
        end: '',
        current: true,
        bullets: [
          'Cut checkout API latency from 420ms to 90ms by caching exchange rates and collapsing three internal calls into one.',
          'Shipped mobile-money retries that recovered 11% of previously failed collections in the first quarter.',
          'Mentored two junior engineers and introduced a pull-request checklist that dropped production rollbacks from 6 to 1 per quarter.',
        ],
      },
      {
        id: 'exp_edu',
        title: 'Junior Developer',
        company: 'Adinkra Digital',
        location: 'Accra, Ghana',
        link: '',
        linkLabel: 'Website',
        start: '2020-08',
        end: '2022-02',
        current: false,
        bullets: [
          'Built the gradebook used by 40 schools, replacing a spreadsheet process that took registrars half a day each week.',
          'Added role-based access and an audit log so exam edits could be traced to a person and a timestamp.',
        ],
      },
    ],
    projects: [
      {
        id: 'proj_market',
        title: 'Makola Price Tracker',
        organization: 'Personal',
        link: 'https://github.com/amamenah/makola',
        linkLabel: 'GitHub',
        start: '2023-01',
        end: '2023-06',
        current: false,
        bullets: [
          'Published a small public dataset of market prices and a chart UI used by 1,200 people in the first month.',
          'Kept hosting cost under $5/month by prerendering pages and serving them from object storage.',
        ],
      },
    ],
    certificates: [
      {
        id: 'cert_aws',
        title: 'AWS Cloud Practitioner',
        issuer: 'Amazon Web Services',
        link: 'https://aws.amazon.com/certification/',
        linkLabel: 'Certificate',
        date: '2024-03',
        bullets: [
          'Covered core AWS services, shared-responsibility security, and simple cost estimates.',
        ],
      },
    ],
    customSections: [
      {
        id: 'custom_vol',
        key: 'volunteering',
        title: 'Volunteering',
        entries: [
          {
            id: 'vol_1',
            title: 'Weekend coding mentor',
            subtitle: 'Girls in ICT Accra',
            location: 'Accra',
            start: '2023-09',
            end: '',
            current: true,
            link: '',
            linkLabel: '',
            bullets: [
              'Run a monthly JavaScript clinic for 15 secondary-school students.',
            ],
            text: '',
          },
        ],
      },
    ],
  };
}

export function sampleDocument() {
  return {
    title: 'Ama Mensah — Software Engineer',
    templateId: 'classic',
    theme: {
      accent: '#1f6b4a',
      font: 'Calibri',
      fontSize: 10.5,
      lineSpacing: 1.28,
      margin: 12,
      dateFormat: 'MMM YYYY',
      pageSize: 'A4',
    },
    sectionOrder: ['summary', 'education', 'skills', 'experience', 'projects', 'certificates', 'custom_vol'],
    hiddenSections: [],
    content: sampleContent(),
  };
}
