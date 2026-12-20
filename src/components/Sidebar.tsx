import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  Image as ImageIcon, 
  History, 
  Sparkles, 
  Monitor, 
  BarChart3, 
  Users, 
  Settings, 
  ChevronLeft, 
  ChevronRight,
  LogOut,
  Camera
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { cn } from '../lib/utils';
import { useAuth } from './AuthProvider';

interface SidebarProps {
  role?: string | null;
}

export const Sidebar: React.FC<SidebarProps> = ({ role }) => {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, isSuperAdmin: authIsSuperAdmin } = useAuth();

  const isSuperAdmin = authIsSuperAdmin || role === 'Super Admin' || role === 'admin';
  const displayName = user?.displayName || user?.full_name || 'Admin';
  const roleLabel = isSuperAdmin ? 'Super Admin' : (user?.partner_name ? `Mitra: ${user.partner_name}` : 'Admin Mitra');
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || (isSuperAdmin ? 'SA' : 'AM');

  const menuItems = [
    { id: 'dashboard', path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard', superAdminOnly: false },
    { id: 'templates', path: '/templates', icon: ImageIcon, label: 'Gallery Templates', superAdminOnly: false },
    { id: 'sessions', path: '/sessions', icon: History, label: 'Sessions', superAdminOnly: false },
    { id: 'ai-gen', path: '/ai-gen', icon: Sparkles, label: 'AI Agent', superAdminOnly: false },
    { id: 'kiosks', path: '/kiosks', icon: Monitor, label: 'Kiosks', superAdminOnly: false },
    { id: 'analytics', path: '/analytics', icon: BarChart3, label: 'Analytics', superAdminOnly: true },
    { id: 'users', path: '/users', icon: Users, label: 'Users', superAdminOnly: true },
    { id: 'settings', path: '/settings', icon: Settings, label: 'Settings', superAdminOnly: false },
  ];

  const handleLogout = () => {
    logout();
  };

  const filteredItems = menuItems.filter(item => !item.superAdminOnly || isSuperAdmin);
  const activeId = menuItems.find(item => location.pathname.startsWith(item.path))?.id || 'dashboard';

  return (
    <aside
      className={cn(
        'h-screen flex-shrink-0 flex flex-col bg-navy text-cream border-r border-navy-soft transition-[width] duration-300 ease-in-out z-50',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      <div className={cn('h-20 flex items-center gap-3', collapsed ? 'justify-center' : 'px-6')}>
        <div className="w-10 h-10 bg-orange rounded-full flex items-center justify-center flex-shrink-0">
          <Camera className="text-navy w-5 h-5" />
        </div>
        {!collapsed && <span className="font-hand text-3xl leading-none text-lime">UniSmiles</span>}
      </div>

      <nav aria-label="Menu utama" className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        {filteredItems.map((item) => {
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={active ? 'page' : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                'w-full h-11 flex items-center gap-3 rounded-full text-sm text-left whitespace-nowrap transition-colors cursor-pointer',
                collapsed ? 'justify-center' : 'px-4',
                active ? 'bg-lime text-ink font-semibold' : 'text-cream/85 font-medium hover:bg-navy-soft hover:text-cream'
              )}
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="p-3 space-y-1">
        <div className={cn('flex items-center gap-3 rounded-2xl', collapsed ? 'justify-center py-2' : 'mb-2 p-3 bg-navy-soft')}>
          <span className="w-9 h-9 rounded-full bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center flex-shrink-0">
            {initials}
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate" title={displayName}>{displayName}</p>
              <p className="text-xs text-cream/75 truncate" title={roleLabel}>{roleLabel}</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Lebarkan menu' : 'Kecilkan menu'}
          className={cn('w-full h-10 flex items-center gap-3 rounded-full text-sm text-cream/85 hover:bg-navy-soft transition-colors cursor-pointer', collapsed ? 'justify-center' : 'px-4')}
        >
          {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          {!collapsed && 'Minimize'}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          title="Logout"
          className={cn('w-full h-10 flex items-center gap-3 rounded-full text-sm text-[#FF9B70] hover:bg-navy-soft transition-colors cursor-pointer', collapsed ? 'justify-center' : 'px-4')}
        >
          <LogOut className="w-5 h-5" />
          {!collapsed && 'Logout'}
        </button>
      </div>
    </aside>
  );
};
