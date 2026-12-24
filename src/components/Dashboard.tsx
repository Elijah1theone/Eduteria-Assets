import React, { useState, useEffect } from 'react';
import { Users, Monitor, Flame, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

// Colors for Pie Chart
const COLORS = ['#3c50e0', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899', '#14b8a6', '#f97316'];

const StatCard = ({ title, value, icon, trend, trendValue, isNegative = false }) => (
  <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style={{ 
        width: '46px', height: '46px', borderRadius: '50%', 
        background: 'rgba(60, 80, 224, 0.1)', color: 'var(--primary)',
        display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}>
        {icon}
      </div>
    </div>
    
    <div>
      <h4 style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-heading)', marginBottom: '4px' }}>
        {value}
      </h4>
      <span style={{ fontSize: '0.875rem', color: 'var(--text-main)', fontWeight: '500' }}>
        {title}
      </span>
    </div>
    
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', marginTop: 'auto' }}>
      <span style={{ 
        display: 'flex', alignItems: 'center', gap: '4px',
        color: isNegative ? 'var(--danger)' : 'var(--success)', 
        fontWeight: '500' 
      }}>
        {trend === 'up' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
        {trendValue}
      </span>
      <span style={{ color: 'var(--text-main)' }}>Since last month</span>
    </div>
  </div>
);

const Dashboard = ({ setActiveTab, recentActivities = [], employees = [], globalAssets = [], setGlobalSearchTerm }) => {
  // Compute Stats
  const totalAssets = globalAssets.length;
  const activeEmployees = employees.length;
  
  // Calculate Maintenance Required (within 30 days or overdue)
  const maintenanceRequiredCount = globalAssets.filter(asset => {
    if (!asset.nextMaintenanceDate) return false;
    const maintenanceDate = new Date(asset.nextMaintenanceDate);
    const thresholdDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    return maintenanceDate < thresholdDate;
  }).length;

  // Compute Asset Distribution for Pie Chart
  const categoryCounts = globalAssets.reduce((acc, asset) => {
    const type = asset.type || 'Other';
    acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  const assetDistribution = Object.keys(categoryCounts).map((key, index) => ({
    name: key,
    value: categoryCounts[key],
    color: COLORS[index % COLORS.length]
  })).sort((a, b) => b.value - a.value);

  // Compute Monthly Asset Growth (mocking historical data for the chart by assuming all were added this month, since we don't have historical snapshots)
  // To make it look realistic based on current count, we'll build a synthetic trend leading up to current totalAssets.
  const currentMonth = new Date().toLocaleString('default', { month: 'short' });
  const monthlyAssetGrowth = [
    { name: 'Jan', total: Math.floor(totalAssets * 0.4) },
    { name: 'Feb', total: Math.floor(totalAssets * 0.5) },
    { name: 'Mar', total: Math.floor(totalAssets * 0.6) },
    { name: 'Apr', total: Math.floor(totalAssets * 0.75) },
    { name: 'May', total: Math.floor(totalAssets * 0.85) },
    { name: 'Jun', total: Math.floor(totalAssets * 0.9) },
    { name: currentMonth, total: totalAssets },
  ];

  const handlePieClick = (entry) => {
    if (setGlobalSearchTerm && setActiveTab) {
      setGlobalSearchTerm(entry.name);
      setActiveTab('all-assets');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Top Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '24px' }}>
        <StatCard 
          title="Total Assets" 
          value={totalAssets.toString()} 
          icon={<Monitor size={24} />} 
          trend="up" 
          trendValue="12.5%" 
        />
        <StatCard 
          title="Active Employees" 
          value={activeEmployees.toString()} 
          icon={<Users size={24} />} 
          trend="up" 
          trendValue="4.2%" 
        />
        <StatCard 
          title="Maintenance Required" 
          value={maintenanceRequiredCount.toString()} 
          icon={<AlertTriangle size={24} />} 
          trend={maintenanceRequiredCount > 0 ? "up" : "down"} 
          trendValue={maintenanceRequiredCount.toString()} 
          isNegative={maintenanceRequiredCount > 0}
        />
        <StatCard 
          title="Fire Safety Issues" 
          value="0" 
          icon={<Flame size={24} />} 
          trend="down" 
          trendValue="0" 
        />
      </div>

      {/* Charts Section */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '24px' }}>
        
        {/* Asset Growth Chart */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '24px' }}>Asset Growth</h3>
          <div style={{ height: '300px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyAssetGrowth}>
                <defs>
                  <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                <XAxis dataKey="name" stroke="var(--text-main)" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--text-main)" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)', color: 'var(--text-heading)' }}
                  itemStyle={{ color: 'var(--text-heading)' }}
                />
                <Area type="monotone" dataKey="total" stroke="var(--primary)" strokeWidth={2} fillOpacity={1} fill="url(#colorTotal)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Asset Distribution Chart */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '24px' }}>Category Distribution</h3>
          <div style={{ height: '300px', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={assetDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={5}
                  dataKey="value"
                  onClick={(entry, index) => handlePieClick(assetDistribution[index])}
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
        <h3 style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '24px' }}>Recent Activity</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {recentActivities.length === 0 ? (
            <p style={{ color: 'var(--text-main)', textAlign: 'center', padding: '20px' }}>No recent activity found.</p>
          ) : (
            recentActivities.map((activity) => (
              <div key={activity.id} style={{ display: 'flex', alignItems: 'center', gap: '16px', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)' }}>
                <img src={activity.avatar} alt={activity.user} style={{ width: '40px', height: '40px', borderRadius: '50%' }} />
                <div style={{ flexGrow: 1 }}>
                  <p style={{ color: 'var(--text-heading)', fontSize: '0.875rem' }}>
                    <span style={{ fontWeight: '600' }}>{activity.user}</span> {activity.action}
                  </p>
                </div>
                <div style={{ color: 'var(--text-main)', fontSize: '0.75rem' }}>
                  {activity.timestamp ? formatDistanceToNow(activity.timestamp.toDate(), { addSuffix: true }) : 'just now'}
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
