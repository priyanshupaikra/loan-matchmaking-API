import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Badge } from './ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Progress } from './ui/progress';
import { toast } from 'sonner';
import { 
  Users, 
  Building2, 
  TrendingUp, 
  Download, 
  Play, 
  Filter,
  Search,
  BarChart3,
  CheckCircle,
  AlertCircle,
  XCircle,
  RefreshCw,
  Moon,
  Sun
} from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Dashboard = () => {
  const [customers, setCustomers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [matches, setMatches] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true); // Start with loading true
  const [matchingInProgress, setMatchingInProgress] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMatchType, setFilterMatchType] = useState('all');
  const [selectedCustomer, setSelectedCustomer] = useState('all');
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
      return savedTheme;
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
  };

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [customersRes, companiesRes, matchesRes, statsRes] = await Promise.all([
        axios.get(`${API}/customers`),
        axios.get(`${API}/companies`),
        axios.get(`${API}/matches`),
        axios.get(`${API}/stats`)
      ]);
      
      setCustomers(customersRes.data);
      setCompanies(companiesRes.data);
      setMatches(matchesRes.data);
      setStats(statsRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load data. Please ensure the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const runMatching = async () => {
    setMatchingInProgress(true);
    toast.info('Matching algorithm started...');
    try {
      await axios.post(`${API}/match`);
      toast.success('Matching completed successfully!');
      
      // Refresh data after matching
      const [matchesRes, statsRes] = await Promise.all([
        axios.get(`${API}/matches`),
        axios.get(`${API}/stats`)
      ]);
      
      setMatches(matchesRes.data);
      setStats(statsRes.data);
    } catch (error) {
      console.error('Error running matching:', error);
      toast.error('Failed to run matching algorithm');
    } finally {
      setMatchingInProgress(false);
    }
  };

  const exportMatches = async () => {
    try {
      const response = await axios.get(`${API}/export`, {
        params: filterMatchType !== 'all' ? { match_type: filterMatchType } : {}
      });
      
      const csvContent = convertToCSV(response.data.data);
      downloadCSV(csvContent, 'loan_matches.csv');
      toast.success('Matches exported successfully!');
    } catch (error) {
      console.error('Error exporting matches:', error);
      toast.error('Failed to export matches');
    }
  };

  const convertToCSV = (data) => {
    if (!data || data.length === 0) return '';
    
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map(row => 
      Object.values(row).map(value => 
        typeof value === 'string' && value.includes(',') ? `"${value}"` : value
      ).join(',')
    );
    
    return [headers, ...rows].join('\n');
  };

  const downloadCSV = (content, filename) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getMatchIcon = (matchType) => {
    switch (matchType) {
      case 'Full Match':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'Partial Match':
        return <AlertCircle className="h-4 w-4 text-yellow-500" />;
      case 'No Match':
        return <XCircle className="h-4 w-4 text-red-500" />;
      default:
        return null;
    }
  };
  
  const getMatchBadgeClass = (matchType) => {
    switch (matchType) {
      case 'Full Match':
        return 'status-full';
      case 'Partial Match':
        return 'status-partial';
      case 'No Match':
        return 'status-none';
      default:
        return 'bg-slate-200 text-slate-800';
    }
  };

  const filteredMatches = matches.filter(match => {
    const matchesSearch = match.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          match.company_name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterMatchType === 'all' || match.match_type === filterMatchType;
    const matchesCustomer = selectedCustomer === 'all' || match.customer_id === selectedCustomer;
    
    return matchesSearch && matchesFilter && matchesCustomer;
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="loading-spinner"></div>
          <p className="mt-4 text-slate-700 dark:text-slate-400">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8 bg-background text-foreground">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-4 fade-in-up">
          <h1 className="text-4xl sm:text-5xl font-bold gradient-text">
            Loan Matchmaking Dashboard
          </h1>
          <p className="text-slate-700 dark:text-slate-300 text-lg max-w-2xl mx-auto">
            Connect customers with the perfect loan companies using intelligent matching algorithms
          </p>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 slide-in-right">
            <Card className="card-hover">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-700 dark:text-slate-300">Total Customers</CardTitle>
                <Users className="h-5 w-5 text-blue-500" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats.total_customers}</div>
              </CardContent>
            </Card>

            <Card className="card-hover">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-700 dark:text-slate-300">Total Companies</CardTitle>
                <Building2 className="h-5 w-5 text-green-500" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats.total_companies}</div>
              </CardContent>
            </Card>

            <Card className="card-hover">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-700 dark:text-slate-300">Match Success Rate</CardTitle>
                <TrendingUp className="h-5 w-5 text-purple-500" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats.match_percentage}%</div>
                <div className="progress-bar mt-2">
                  <div className="progress-fill" style={{ width: `${stats.match_percentage}%` }}></div>
                </div>
              </CardContent>
            </Card>

            <Card className="card-hover">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-slate-700 dark:text-slate-300">Total Matches</CardTitle>
                <BarChart3 className="h-5 w-5 text-orange-500" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats.total_matches}</div>
                <div className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {stats.full_matches} full, {stats.partial_matches} partial
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Action Bar & Filters */}
        <Card>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
              <div className="flex items-center gap-4">
                  <Button onClick={runMatching} disabled={matchingInProgress} className="btn-primary">
                      {matchingInProgress ? (
                          <><RefreshCw className="mr-2 h-4 w-4 animate-spin" /> Running...</>
                      ) : (
                          <><Play className="mr-2 h-4 w-4" /> Run Matching</>
                      )}
                  </Button>
                  <Button onClick={exportMatches} className="btn-secondary">
                      <Download className="mr-2 h-4 w-4" /> Export
                  </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button onClick={toggleTheme} variant="ghost" size="icon" aria-label="Toggle Theme">
                    <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                    <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                    <span className="sr-only">Toggle theme</span>
                </Button>
                <Button onClick={fetchInitialData} variant="ghost" size="icon" aria-label="Refresh Data">
                    <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <Input
                  placeholder="Search customers or companies..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex items-center gap-4 w-full sm:w-auto">
                <Select value={filterMatchType} onValueChange={setFilterMatchType}>
                  <SelectTrigger className="w-full sm:w-40">
                    <SelectValue placeholder="Match Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="Full Match">Full Match</SelectItem>
                    <SelectItem value="Partial Match">Partial Match</SelectItem>
                    <SelectItem value="No Match">No Match</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue placeholder="Select Customer" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Customers</SelectItem>
                    {customers.map(customer => (
                      <SelectItem key={customer.customer_id} value={customer.customer_id}>
                        {customer.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Matches Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Match Results
            </CardTitle>
            <CardDescription className="text-slate-700 dark:text-slate-300">
              Showing {filteredMatches.length} of {matches.length} total results
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Match Type</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead className="min-w-[250px]">Reasons</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMatches.map((match) => (
                    <TableRow key={match.id} className="dark:hover:bg-slate-800/50">
                      <TableCell className="font-medium">
                        <div>
                          <div className="font-semibold">{match.customer_name}</div>
                          <div className="text-sm text-slate-600 dark:text-slate-400">ID: {match.customer_id}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-semibold">{match.company_name}</div>
                          <div className="text-sm text-slate-600 dark:text-slate-400">ID: {match.company_id}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                         <div className={`status-indicator ${getMatchBadgeClass(match.match_type)}`}>
                           {match.match_type}
                         </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-slate-200 dark:bg-slate-700 rounded-full h-2">
                            <div 
                              className="bg-gradient-to-r from-blue-500 to-purple-500 h-2 rounded-full transition-all duration-500" 
                              style={{ width: `${match.match_score * 100}%` }}
                            ></div>
                          </div>
                          <span className="text-sm font-medium w-10 text-right">
                            {Math.round(match.match_score * 100)}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                         <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-1">
                            {match.reasons.map((reason, index) => (
                              <li key={index} className="flex items-start">
                                <span className="mr-2 mt-1">•</span>
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              
              {filteredMatches.length === 0 && (
                <div className="text-center py-12">
                  <div className="text-foreground/50 text-lg">No matches found</div>
                  <p className="text-slate-600 dark:text-slate-400 mt-2">Try adjusting your filters or run the matching algorithm.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Top Companies */}
        {stats && stats.top_companies.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Top Performing Companies
              </CardTitle>
              <CardDescription className="text-slate-700 dark:text-slate-300">
                Companies with the highest number of successful matches.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {stats.top_companies.map((company, index) => (
                  <div key={company.company_id} className="flex items-center justify-between p-4 bg-background rounded-lg border">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center justify-center w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 text-white rounded-full font-bold text-sm">
                        {index + 1}
                      </div>
                      <div>
                        <div className="font-semibold">{company.company_name}</div>
                        <div className="text-sm text-slate-600 dark:text-slate-400">ID: {company.company_id}</div>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-lg px-3 py-1">
                      {company.match_count} matches
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Dashboard;

