#include <sys/resource.h>
#include <sys/wait.h>
#include <unistd.h>
#include <stdio.h>
#include <time.h>
int main(int c,char**v){struct timespec a,b;clock_gettime(CLOCK_MONOTONIC,&a);pid_t p=fork();if(!p){execvp(v[1],v+1);_exit(127);}int s;struct rusage r;wait4(p,&s,0,&r);clock_gettime(CLOCK_MONOTONIC,&b);fprintf(stderr,"\n%.3f %ld\n",(b.tv_sec-a.tv_sec)*1e3+(b.tv_nsec-a.tv_nsec)/1e6,r.ru_maxrss);return 0;}
