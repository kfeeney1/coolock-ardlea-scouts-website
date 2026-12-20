import { CalendarAccessProvider } from "./hooks/useCalendarAccess";
import { leaderLegacyRedirects } from "./navigation/leaderNavigation";
import { lazy, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import { AdminAuthProvider } from "./components/admin/AdminAuthProvider";
import ReportDownloadExperience from "./components/admin/GeneratedReportDialog";
import LeaderRecordRoutePreloader from "./components/admin/LeaderRecordRoutePreloader";
import MemberCardNavigation from "./components/admin/MemberCardNavigation";
import ProtectedAdminRoute from "./components/admin/ProtectedAdminRoute";
import ProtectedSiteSettingsRoute from "./components/admin/ProtectedSiteSettingsRoute";
import ProtectedJoinManagementRoute from "./components/admin/ProtectedJoinManagementRoute";
import ProtectedSuperAdminRoute from "./components/admin/ProtectedSuperAdminRoute";
import DropdownBackgroundScrollLockBridge from "./components/DropdownBackgroundScrollLockBridge";
import Layout from "./components/Layout";
import { PublicSiteContentProvider } from "./components/PublicSiteContentProvider";
import RecordBackNavigationBridge from "./components/RecordBackNavigationBridge";
import RouteScrollManager from "./components/RouteScrollManager";
import TransientOverlayBackDismissBridge from "./components/TransientOverlayBackDismissBridge";
import ParentConsentDraftGuard from "./components/parent/ParentConsentDraftGuard";
import ThemeExperienceProvider from "./theme/ThemeExperienceProvider";
import { loadWeeklySectionTracker } from "./navigation/leaderRoutePreloads";

const Home = lazy(() => import("./pages/Home"));
const About = lazy(() => import("./pages/About"));
const Activities = lazy(() => import("./pages/Activities"));
const EventConsent = lazy(() => import("./pages/EventConsent"));
const CalendarSourceDetails = lazy(() => import("./pages/CalendarSourceDetails"));
const ScheduleMaintenanceTask = lazy(() => import("./pages/ScheduleMaintenanceTask"));
const MaintenanceAppointment = lazy(() => import("./pages/MaintenanceAppointment"));
const GroupCalendar = lazy(() => import("./pages/GroupCalendar"));
const Maintenance = lazy(() => import("./pages/Maintenance"));
const ParentPortal = lazy(() => import("./pages/ParentPortal"));
const ParentMemberInactivation = lazy(() => import("./pages/ParentMemberInactivation"));
const Join = lazy(() => import("./pages/Join"));
const Contact = lazy(() => import("./pages/Contact"));
const HallHire = lazy(() => import("./pages/HallHire"));
const Privacy = lazy(() => import("./pages/Privacy"));
const PolicyDocuments = lazy(() => import("./pages/PolicyDocuments"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const LeaderRegister = lazy(() => import("./pages/LeaderRegister"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const LeaderPollsPage = lazy(() => import("./pages/LeaderPollsPage"));
const LeaderRequests = lazy(() => import("./pages/LeaderRequests"));
const LeaderAccessManagement = lazy(() => import("./pages/LeaderAccessManagement"));
const RolesAndPermissions = lazy(() => import("./pages/RolesAndPermissions"));
const ActivityLog = lazy(() => import("./pages/ActivityLog"));
const LeaderProfile = lazy(() => import("./pages/LeaderProfile"));
const ScouterConsentPage = lazy(() => import("./pages/ScouterConsentPage"));
const ReportsHome = lazy(() => import("./pages/ReportsHome"));
const LeaderReports = lazy(() => import("./pages/LeaderReports"));
const QuartermasterReports = lazy(() => import("./pages/QuartermasterReports"));
const AttendanceInsights = lazy(() => import("./pages/AttendanceInsights"));
const LeaderCommunications = lazy(() => import("./pages/LeaderCommunications"));
const FinancialSummaryReport = lazy(() => import("./pages/FinancialSummaryReport"));
const GroupFloatsReport = lazy(() => import("./pages/GroupFloatsReport"));
const GroupSubsReport = lazy(() => import("./pages/GroupSubsReport"));
const YouthConsentStatusReport = lazy(() => import("./pages/YouthConsentStatusReport"));
const EventRosterReport = lazy(() => import("./pages/EventRosterReport"));
const EventConsentStatusReport = lazy(() => import("./pages/EventConsentStatusReport"));
const NamedMembershipReport = lazy(() => import("./pages/NamedMembershipReport"));
const MembershipTotalsReport = lazy(() => import("./pages/MembershipTotalsReport"));
const MeetingRecordsReport = lazy(() => import("./pages/MeetingRecordsReport"));
const MeetingRecords = lazy(() => import("./pages/MeetingRecords"));
const WeeklySectionTracker = lazy(loadWeeklySectionTracker);
const CreateWeeklyMeetingPage = lazy(() => import("./pages/CreateWeeklyMeetingPage"));
const CopyWeeklyMeetingPage = lazy(() => import("./pages/CopyWeeklyMeetingPage"));
const CreateEventPage = lazy(() => import("./pages/CreateEventPage"));
const EventEditPage = lazy(() => import("./pages/EventEditPage"));
const BadgeworkProgressReport = lazy(() => import("./pages/BadgeworkProgressReport"));
const BadgeworkTracking = lazy(() => import("./pages/BadgeworkTracking"));
const EquipmentManagement = lazy(() => import("./pages/EquipmentManagement"));
const EquipmentIssuesPage = lazy(() => import("./pages/EquipmentIssuesPage"));
const ProgrammeEquipment = lazy(() => import("./pages/ProgrammeEquipment"));
const EquipmentRecordPage = lazy(() => import("./pages/EquipmentRecordPage"));
const EquipmentStoreMovePage = lazy(() => import("./pages/EquipmentStoreMovePage"));
const SectionCashbook = lazy(() => import("./pages/SectionCashbook"));
const OrganisationChart = lazy(() => import("./pages/OrganisationChart"));
const ConsentManagement = lazy(() => import("./pages/ConsentManagement"));
const ConsentRecordPage = lazy(() => import("./pages/ConsentRecordPage"));
const MemberMedicalDirectory = lazy(() => import("./pages/MemberMedicalDirectory"));
const QuickMedicalInformationPage = lazy(() => import("./pages/QuickMedicalInformationPage"));
const LeaderInfo = lazy(() => import("./pages/LeaderInfo"));
const AddWaitingListEntry = lazy(() => import("./pages/AddWaitingListEntry"));
const JoinManagement = lazy(() => import("./pages/JoinManagement"));
const JoinRecordPage = lazy(() => import("./pages/JoinRecordPage"));
const MemberManagement = lazy(() => import("./pages/MemberManagement"));
const MemberRecordPage = lazy(() => import("./pages/MemberRecordPage"));
const SubsManagement = lazy(() => import("./pages/SubsManagement"));
const EventsManagement = lazy(() => import("./pages/EventsManagement"));
const EventRecordPage = lazy(() => import("./pages/EventRecordPage"));
const EventConsentManagement = lazy(() => import("./pages/EventConsentManagement"));
const ParentAccessManagement = lazy(() => import("./pages/ParentAccessManagement"));
const SiteSettings = lazy(() => import("./pages/SiteSettings"));
const SystemInformation = lazy(() => import("./pages/SystemInformation"));
const HallBookings = lazy(() => import("./pages/HallBookings"));

function protectedRoute(element: ReactNode) { return <ProtectedAdminRoute>{element}</ProtectedAdminRoute>; }
function protectedSettingsRoute(element: ReactNode) { return protectedRoute(<ProtectedSiteSettingsRoute>{element}</ProtectedSiteSettingsRoute>); }
function protectedSuperAdminRoute(element: ReactNode) { return protectedRoute(<ProtectedSuperAdminRoute>{element}</ProtectedSuperAdminRoute>); }

export default function App() {
  return (
    <PublicSiteContentProvider><AdminAuthProvider><CalendarAccessProvider><ThemeExperienceProvider><ParentConsentDraftGuard>
      <RouteScrollManager /><DropdownBackgroundScrollLockBridge /><TransientOverlayBackDismissBridge /><RecordBackNavigationBridge /><LeaderRecordRoutePreloader /><MemberCardNavigation /><ReportDownloadExperience />
      <Routes><Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/whos-who" element={<Navigate to="/about" replace />} />
        <Route path="/activities" element={<Activities />} />
        <Route path="/activities/consent" element={<Navigate to="/parent#parent-medical-consent" replace />} />
        <Route path="/event-consent/:token" element={<EventConsent />} />
        <Route path="/calendar/maintenance/tasks" element={<ScheduleMaintenanceTask />} />
        <Route path="/calendar/maintenance/tasks/:taskId" element={<ScheduleMaintenanceTask />} />
        <Route path="/calendar/maintenance/:id" element={<MaintenanceAppointment />} />
        <Route path="/calendar/maintenance/:id/edit" element={<MaintenanceAppointment />} />
        <Route path="/calendar" element={<GroupCalendar />} />
        <Route path="/calendar/source/:collection/:id" element={<CalendarSourceDetails />} />
        <Route path="/maintenance/*" element={<Maintenance />} />
        <Route path="/parent" element={<ParentPortal />} />
        <Route path="/parent/member-action/:actionToken" element={<ParentMemberInactivation />} />
        <Route path="/join" element={<Join />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/hall-hire" element={<HallHire />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/policies" element={<PolicyDocuments />} />
        <Route path="/leader/login" element={<AdminLogin />} />
        <Route path="/leader/register" element={<LeaderRegister />} />
        <Route path="/leader" element={protectedRoute(<AdminDashboard />)} />
        <Route path="/leader/polls" element={protectedRoute(<LeaderPollsPage />)} />
        <Route path="/leader/requests" element={protectedRoute(<LeaderRequests />)} />
        <Route path="/leader/access" element={protectedRoute(<LeaderAccessManagement />)} />
        <Route path="/leader/access/:leaderUid" element={protectedRoute(<LeaderAccessManagement />)} />
        <Route path="/leader/roles" element={protectedRoute(<RolesAndPermissions />)} />
        <Route path="/leader/activity" element={protectedRoute(<ActivityLog />)} />
        <Route path="/leader/profile" element={protectedRoute(<LeaderProfile />)} />
        <Route path="/leader/profile/consent" element={protectedRoute(<ScouterConsentPage />)} />
        <Route path="/leader/reports/financial-summary" element={protectedRoute(<FinancialSummaryReport />)} />
        <Route path="/leader/reports/floats" element={protectedRoute(<GroupFloatsReport />)} />
        <Route path="/leader/reports/subs" element={protectedRoute(<GroupSubsReport />)} />
        <Route path="/leader/reports/youth-consent" element={protectedRoute(<YouthConsentStatusReport />)} />
        <Route path="/leader/reports/event-roster" element={protectedRoute(<EventRosterReport />)} />
        <Route path="/leader/reports/event-consent" element={protectedRoute(<EventConsentStatusReport />)} />
        <Route path="/leader/reports/member-list" element={protectedRoute(<NamedMembershipReport />)} />
        <Route path="/leader/reports/membership" element={protectedRoute(<MembershipTotalsReport />)} />
        <Route path="/leader/reports/meetings" element={protectedRoute(<MeetingRecordsReport />)} />
        <Route path="/leader/reports/home" element={protectedRoute(<ReportsHome />)} />
        <Route path="/leader/reports" element={protectedRoute(<LeaderReports />)} />
        <Route path="/leader/qm-reports" element={protectedRoute(<QuartermasterReports />)} />
        <Route path="/leader/attendance" element={protectedRoute(<AttendanceInsights />)} />
        <Route path="/leader/communications" element={protectedRoute(<LeaderCommunications />)} />
        <Route path="/leader/meetings" element={protectedRoute(<MeetingRecords />)} />
        <Route path="/leader/weekly" element={protectedRoute(<WeeklySectionTracker />)} />
        <Route path="/leader/hall" element={protectedRoute(<HallBookings />)} />
        <Route path="/leader/hall/:bookingId" element={protectedRoute(<HallBookings />)} />
        <Route path="/leader/weekly/create" element={protectedRoute(<CreateWeeklyMeetingPage />)} />
        <Route path="/leader/weekly/copy/:sourceId" element={protectedRoute(<CopyWeeklyMeetingPage />)} />
        <Route path="/leader/reports/badgework" element={protectedRoute(<BadgeworkProgressReport />)} />
        <Route path="/leader/badgework" element={protectedRoute(<BadgeworkTracking />)} />
        <Route path="/leader/equipment" element={protectedRoute(<EquipmentManagement />)} />
        <Route path="/leader/equipment/inventory" element={protectedRoute(<EquipmentManagement inventoryOnly />)} />
        <Route path="/leader/equipment/issues" element={protectedRoute(<EquipmentIssuesPage />)} />
        <Route path="/leader/programme-equipment" element={protectedRoute(<ProgrammeEquipment />)} />
        <Route path="/leader/equipment/:equipmentId/move-store" element={protectedRoute(<EquipmentStoreMovePage />)} />
        <Route path="/leader/equipment/:equipmentId" element={protectedRoute(<EquipmentRecordPage />)} />
        <Route path="/leader/finance" element={protectedRoute(<SectionCashbook />)} />
        <Route path="/leader/organisation" element={protectedRoute(<OrganisationChart />)} />
        <Route path="/leader/consents" element={protectedRoute(<ConsentManagement />)} />
        <Route path="/leader/consents/:consentId" element={protectedRoute(<ConsentRecordPage />)} />
        <Route path="/leader/medical" element={protectedRoute(<MemberMedicalDirectory />)} />
        <Route path="/leader/medical/:consentId" element={protectedRoute(<QuickMedicalInformationPage />)} />
        <Route path="/leader/info" element={protectedRoute(<LeaderInfo />)} />
        <Route path="/leader/join" element={protectedRoute(<ProtectedJoinManagementRoute><JoinManagement /></ProtectedJoinManagementRoute>)} />
        <Route path="/leader/join/add" element={protectedRoute(<AddWaitingListEntry />)} />
        <Route path="/leader/join/:applicationId" element={protectedRoute(<ProtectedJoinManagementRoute><JoinRecordPage /></ProtectedJoinManagementRoute>)} />
        <Route path="/leader/members" element={protectedRoute(<MemberManagement />)} />
        <Route path="/leader/members/:memberId" element={protectedRoute(<MemberRecordPage />)} />
        <Route path="/leader/subs" element={protectedRoute(<SubsManagement />)} />
        <Route path="/leader/member-history" element={<Navigate to={leaderLegacyRedirects["/leader/member-history"]} replace />} />
        <Route path="/leader/events" element={protectedRoute(<EventsManagement />)} />
        <Route path="/leader/events/create" element={protectedRoute(<CreateEventPage />)} />
        <Route path="/leader/events/:eventId" element={protectedRoute(<EventRecordPage />)} />
        <Route path="/leader/events/:eventId/edit" element={protectedRoute(<EventEditPage />)} />
        <Route path="/leader/event-consent" element={protectedRoute(<EventConsentManagement />)} />
        <Route path="/leader/parent-access" element={protectedRoute(<ParentAccessManagement />)} />
        <Route path="/leader/policies" element={protectedRoute(<PolicyDocuments />)} />
        <Route path="/leader/settings" element={protectedSettingsRoute(<SiteSettings />)} />
        <Route path="/leader/system" element={protectedSuperAdminRoute(<SystemInformation />)} />
      </Route></Routes>
    </ParentConsentDraftGuard></ThemeExperienceProvider></CalendarAccessProvider></AdminAuthProvider></PublicSiteContentProvider>
  );
}
