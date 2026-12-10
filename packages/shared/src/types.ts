export const BRAND = {
  name: 'GurukulSetu',
  hindiName: 'गुरुकुल सेतु',
  tagline: 'Seekho. Badho. Safal Bano.',
  colors: {
    primary: '#3155D9',
    darkNavy: '#10192E',
    background: '#F5F7FC',
    white: '#FFFFFF',
    accent: '#F5A623',
    success: '#16A36A',
  },
} as const;

export type UserRole = 'student' | 'admin';
export type AccountStatus = 'active' | 'inactive' | 'suspended';
export type CourseStatus = 'draft' | 'published' | 'archived';
export type CourseVisibility = 'private' | 'platform_assigned';
export type ContentType =
  | 'video'
  | 'pdf'
  | 'image'
  | 'text'
  | 'assignment'
  | 'resource'
  | 'link';
export type CertificateStatus = 'valid' | 'revoked';

export interface StudentUser {
  id: string;
  email: string;
  fullName: string;
  mobileNumber: string;
  username: string;
  role: 'student';
  accountStatus: AccountStatus;
  emailVerified: boolean;
  bio?: string | null;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  role: 'admin';
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export interface PlatformInfo {
  id: string;
  platformKey: string;
  name: string;
  primaryUrl: string;
  isActive: boolean;
  domains: string[];
}

export interface CourseSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl: string | null;
  bannerUrl: string | null;
  instructorName: string;
  category: string;
  durationLabel: string;
  status: CourseStatus;
  totalSections: number;
  totalLectures: number;
  completionPercentage: number;
  completedItems: number;
  totalRequiredItems: number;
  lastAccessedAt: string | null;
  grantedAt: string;
}

export interface ContentItemDTO {
  id: string;
  courseId: string;
  sectionId: string;
  folderId: string | null;
  title: string;
  description: string | null;
  contentType: ContentType;
  sortOrder: number;
  durationSeconds: number;
  isRequired: boolean;
  requireFullWatch: boolean;
  allowDownload: boolean;
  textContent: string | null;
  externalUrl: string | null;
  fileAssetId: string | null;
  fileName: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  progress?: {
    watchedSeconds: number;
    lastPositionSeconds: number;
    watchedPercentage: number;
    isCompleted: boolean;
    completedAt: string | null;
  };
}

export interface FolderDTO {
  id: string;
  sectionId: string;
  parentFolderId: string | null;
  title: string;
  sortOrder: number;
  items: ContentItemDTO[];
  subfolders: FolderDTO[];
}

export interface SectionDTO {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  completionPercentage: number;
  folders: FolderDTO[];
  items: ContentItemDTO[];
}

export interface CoursePlayerDTO {
  course: CourseSummary;
  sections: SectionDTO[];
  certificate: CertificateDTO | null;
  canGenerateCertificate: boolean;
}

export interface CertificateDTO {
  id: string;
  certificateId: string;
  userId: string;
  courseId: string;
  courseTitle: string;
  studentName: string;
  studentEmail: string;
  studentUsername: string;
  status: CertificateStatus;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  verificationUrl: string;
  qrCodeDataUrl?: string;
}

export interface VerificationResultDTO {
  verified: boolean;
  message: string;
  certificate?: {
    certificateId: string;
    studentName: string;
    studentEmail: string;
    courseName: string;
    issueDate: string;
    status: CertificateStatus;
  };
}
