import { Users, Monitor, Flame, AlertTriangle, Package } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const COLORS = ['#3c50e0', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899', '#14b8a6', '#f97316'];

interface StatCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  isAlert?: boolean;
  onClick?: () => void;
}

const StatCard = ({ title, value, subtitle, icon, isAlert = false, onClick }: StatCardProps) => (
  <div
    className="glass-panel"
    onClick={onClick}
    style={{
      padding: '24px',
      display: 'flex',
      flexDirection: 'column',
      gap: '14px',
      cursor: onClick ? 'pointer' : 'default',
      transition: 'transform 0.15s ease',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{
        width: '46px',
        height: '46px',
        borderRadius: '50%',
        background: isAlert ? 'rgba(239, 68, 68, 0.12)' : 'rgba(60, 80, 224, 0.1)',
        color: isAlert ? 'var(--danger)' : 'var(--primary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        {icon}
      </div>
    </div>

    <div>
      <h4 style={{ fontSize: '1.65rem', fontWeight: '700', color: 'var(--text-heading)', marginBottom: '4px' }}>
        {value}
      </h4>
      <span style={{ fontSize: '0.875rem', color: 'var(--text-main)', fontWeight: '500' }}>
        {title}
      </span>
    </div>

    <div style={{ fontSize: '0.8rem', color: isAlert ? 'var(--danger)' : 'var(--text-main)', marginTop: 'auto' }}>
      {subtitle}
    </div>
  </div>
);

const Dashboard = ({
  setActiveTab,
  recentActivities = [],
  employees = [],
  globalAssets = [],
  fireExtinguishers = [],
  setGlobalSearchTerm,
}: any) => {
  const totalAssets = globalAssets.length;
  const activeEmployees = employees.length;

  const warehouseAssetsCount = globalAssets.filter(
    (a: any) => a.assignedTo === 'Unassigned' || a.status === 'In Storage'
  ).length;
  const deptAssignedCount = globalAssets.filter(
    (a: any) => String(a.assignedTo || '').startsWith('Department:')
  ).length;
  const employeeAssignedCount = Math.max(0, totalAssets - warehouseAssetsCount - deptAssignedCount);

  const maintenanceRequiredCount = globalAssets.filter((asset: any) => {
    if (!asset.nextMaintenanceDate) return false;
    const maintenanceDate = new Date(asset.nextMaintenanceDate);
    const thresholdDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return maintenanceDate < thresholdDate;
  }).length;

  const fireIssuesCount = fireExtinguishers.filter((fe: any) => {
    if (fe.status === 'Refill Needed') return true;
    if (!fe.expiry) return false;
    return new Date(fe.expiry) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }).length;

  const allocationData = [
    { name: 'Employees', count: employeeAssignedCount },
    { name: 'Departments', count: deptAssignedCount },
    { name: 'Main Warehouse', count: warehouseAssetsCount },
  ];

  const categoryCounts = globalAssets.reduce((acc: Record<string, number>, asset: any) => {
    const type = asset.type || 'Other';
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  const assetDistribution = Object.keys(categoryCounts).map((key, index) => ({
    name: key,
    value: categoryCounts[key],
    color: COLORS[index % COLORS.length],
  })).sort((a, b) => b.value - a.value);

  const handlePieClick = (entry: any) => {
    if (entry && setGlobalSearchTerm && setActiveTab) {
      setGlobalSearchTerm(entry.name);
      setActiveTab('all-assets');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Stats Grid (Real Live Data) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
        <StatCard
          title="Total Assets"
          value={totalAssets.toString()}
          subtitle={`${employeeAssignedCount + deptAssignedCount} active • ${warehouseAssetsCount} in warehouse`}
          icon={<Monitor size={24} />}
          onClick={() => setActiveTab && setActiveTab('all-assets')}
        />
        <StatCard
          title="Main Warehouse (Rajeev Nagar)"
          value={warehouseAssetsCount.toString()}
          subtitle="Ready for assignment"
          icon={<Package size={24} />}
          onClick={() => setActiveTab && setActiveTab('all-assets')}
        />
        <StatCard
          title="Active Employees"
          value={activeEmployees.toString()}
          subtitle={`${deptAssignedCount} dept-assigned assets`}
          icon={<Users size={24} />}
          onClick={() => setActiveTab && setActiveTab('employees')}
        />
        <StatCard
          title="Maintenance & Fire Alerts"
          value={(maintenanceRequiredCount + fireIssuesCount).toString()}
          subtitle={`${maintenanceRequiredCount} maint. due • ${fireIssuesCount} fire safety`}
          icon={fireIssuesCount > 0 ? <Flame size={24} /> : <AlertTriangle size={24} />}
          isAlert={maintenanceRequiredCount + fireIssuesCount > 0}
          onClick={() => setActiveTab && setActiveTab(fireIssuesCount > 0 ? 'fire' : 'all-assets')}
        />
      </div>

      {/* Charts Section */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
        {/* Real Allocation Breakdown */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '600', marginBottom: '20px' }}>Asset Allocation</h3>
          <div style={{ height: '280px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={allocationData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                <XAxis dataKey="name" stroke="var(--text-main)" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--text-main)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)', color: 'var(--text-heading)' }}
                  itemStyle={{ color: 'var(--text-heading)' }}
                />
                <Bar dataKey="count" fill="var(--primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Asset Distribution Chart */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: '600', marginBottom: '20px' }}>Category Distribution (Click to Filter)</h3>
          <div style={{ height: '280px', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={assetDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={4}
                  dataKey="value"
                  onClick={(_, index) => handlePieClick(assetDistribution[index])}
                  style={{ cursor: 'pointer' }}
                >
                  {assetDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: 'var(--bg-panel)', border: 'none', borderRadius: '8px', boxShadow: 'var(--shadow-default)', color: 'var(--text-heading)' }}
                  itemStyle={{ color: 'var(--text-heading)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="glass-panel" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '1.15rem', fontWeight: '600', marginBottom: '20px' }}>Recent Activity</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {recentActivities.length === 0 ? (
            <p style={{ color: 'var(--text-main)', textAlign: 'center', padding: '20px' }}>No recent activity found.</p>
          ) : (
            recentActivities.map((activity: any) => (
              <div key={activity.id} style={{ display: 'flex', alignItems: 'center', gap: '16px', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <img src={activity.avatar} alt={activity.user} style={{ width: '40px', height: '40px', borderRadius: '50%' }} />
                <div style={{ flexGrow: 1 }}>
                  <p style={{ color: 'var(--text-heading)', fontSize: '0.875rem' }}>
                    <span style={{ fontWeight: '600' }}>{activity.user}</span> {activity.action}
                  </p>
                </div>
                <div style={{ color: 'var(--text-main)', fontSize: '0.75rem' }}>
                  {activity.timestamp
                    ? formatDistanceToNow(
                        typeof activity.timestamp?.toDate === 'function'
                          ? activity.timestamp.toDate()
                          : new Date(activity.timestamp),
                        { addSuffix: true }
                      )
                    : 'just now'}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
