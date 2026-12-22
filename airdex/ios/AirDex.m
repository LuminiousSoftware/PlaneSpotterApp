#include <string.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

// Only packaged assets are served. Supabase HTTPS requests retain their normal browser origin and RLS.
static BOOL local(NSURL *url) {
    return [url.scheme isEqualToString:@"airapp"] && [url.host isEqualToString:@"localhost"];
}

@interface Assets : NSObject <WKURLSchemeHandler>
@end
@implementation Assets
- (void)webView:(WKWebView *)web startURLSchemeTask:(id<WKURLSchemeTask>)task {
    NSURL *url = task.request.URL;
    NSString *root = [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"www"];
    NSString *name = [url.path isEqualToString:@"/"] ? @"index.html" : url.path;
    NSString *file = [root stringByAppendingPathComponent:name].stringByStandardizingPath;
    NSString *mime = @{@"html":@"text/html", @"js":@"text/javascript", @"css":@"text/css",
                       @"jpg":@"image/jpeg", @"svg":@"image/svg+xml", @"woff2":@"font/woff2",
                       @"png":@"image/png"}[file.pathExtension];
    NSData *data = nil;
    if (local(url) && mime && [file hasPrefix:[root stringByAppendingString:@"/"]]) {
        data = [NSData dataWithContentsOfFile:file];
    }
    if (!data) {
        [task didFailWithError:[NSError errorWithDomain:NSURLErrorDomain code:NSURLErrorFileDoesNotExist userInfo:nil]];
        return;
    }
    NSHTTPURLResponse *response = [[NSHTTPURLResponse alloc] initWithURL:url statusCode:200 HTTPVersion:@"HTTP/1.1" headerFields:@{@"Content-Type":mime, @"Access-Control-Allow-Origin":@"*"}];
    [task didReceiveResponse:response];
    [task didReceiveData:data];
    [task didFinish];
}
- (void)webView:(WKWebView *)web stopURLSchemeTask:(id<WKURLSchemeTask>)task {}
@end

@interface ShareHandler : NSObject <WKScriptMessageHandlerWithReply>
@property(nonatomic,weak) UIViewController *presenter;
@end
@implementation ShareHandler
- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id, NSString *))reply {
    if (!message.frameInfo.mainFrame || !local(message.webView.URL) ||
        ![message.body isKindOfClass:NSDictionary.class] || !self.presenter || self.presenter.presentedViewController) {
        reply(nil, @"Sharing unavailable"); return;
    }
    NSString *base64 = message.body[@"base64"];
    NSString *kind = message.body[@"kind"];
    if (![base64 isKindOfClass:NSString.class] || base64.length > 23000000 ||
        ![@[@"pdf", @"png"] containsObject:kind]) { reply(nil, @"Invalid card file"); return; }
    NSData *data = [[NSData alloc] initWithBase64EncodedString:base64 options:0];
    const char *magic = [kind isEqualToString:@"pdf"] ? "%PDF" : "\x89PNG";
    if (data.length < 8 || memcmp(data.bytes, magic, 4)) { reply(nil, @"Invalid card data"); return; }
    NSURL *dir = [[NSURL fileURLWithPath:NSTemporaryDirectory()] URLByAppendingPathComponent:NSUUID.UUID.UUIDString];
    NSURL *url = [dir URLByAppendingPathComponent:[@"AirDex." stringByAppendingString:kind]];
    NSFileManager *files = NSFileManager.defaultManager;
    if (![files createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:nil error:NULL] ||
        ![data writeToURL:url options:NSDataWritingAtomic | NSDataWritingFileProtectionComplete error:NULL]) {
        reply(nil, @"Could not save export"); return;
    }
    UIActivityViewController *vc = [[UIActivityViewController alloc] initWithActivityItems:@[url] applicationActivities:nil];
    vc.popoverPresentationController.sourceView = self.presenter.view;
    vc.popoverPresentationController.sourceRect = self.presenter.view.bounds;
    vc.completionWithItemsHandler = ^(UIActivityType activity, BOOL done, NSArray *items, NSError *error) {
        [files removeItemAtURL:dir error:NULL];
        reply(@(done), error.localizedDescription);
    };
    [self.presenter presentViewController:vc animated:YES completion:nil];
}
@end

@interface AirView : UIViewController <WKNavigationDelegate>
@property(nonatomic,strong) WKWebView *web;
@property(nonatomic,copy) NSString *pending;
@property(nonatomic) BOOL ready;
@end

@implementation AirView
- (UIStatusBarStyle)preferredStatusBarStyle { return UIStatusBarStyleLightContent; }
- (void)viewDidLoad {
    [super viewDidLoad];
    self.overrideUserInterfaceStyle = UIUserInterfaceStyleDark;
    self.view.backgroundColor = [UIColor colorWithRed:0.035 green:0.075 blue:0.118 alpha:1];
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [config setURLSchemeHandler:[Assets new] forURLScheme:@"airapp"];
    ShareHandler *share = [ShareHandler new];
    share.presenter = self;
    [config.userContentController addScriptMessageHandlerWithReply:share contentWorld:WKContentWorld.pageWorld name:@"airShare"];
    self.web = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
    self.web.navigationDelegate = self;
    self.web.opaque = NO;
    self.web.backgroundColor = self.view.backgroundColor;
    self.web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    self.web.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:self.web];
    UILayoutGuide *safe = self.view.safeAreaLayoutGuide;
    [NSLayoutConstraint activateConstraints:@[
        [self.web.topAnchor constraintEqualToAnchor:safe.topAnchor],
        [self.web.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor],
        [self.web.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor],
        [self.web.trailingAnchor constraintEqualToAnchor:safe.trailingAnchor]
    ]];
    [self start];
}
- (void)start {
    self.ready = NO;
    [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"airapp://localhost/"]]];
}
- (void)openCard:(NSURL *)url {
    if (![url.scheme isEqualToString:@"airdex"] || ![url.host isEqualToString:@"catch"]) return;
    NSUUID *uuid = [[NSUUID alloc] initWithUUIDString:url.lastPathComponent];
    if (!uuid) return;
    self.pending = uuid.UUIDString.lowercaseString;
    [self sendCard];
}
- (void)sendCard {
    if (!self.ready || !self.pending) return;
    [self.web evaluateJavaScript:[NSString stringWithFormat:@"location.hash='catch/%@';true", self.pending] completionHandler:nil];
    self.pending = nil;
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
    self.ready = YES;
    [self sendCard];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web { [self start]; }
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action
 decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
    decision(local(action.request.URL) ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
@end

@interface AirScene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@end
@implementation AirScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    AirView *root = [AirView new];
    self.window.rootViewController = root;
    [self.window makeKeyAndVisible];
    [root openCard:options.URLContexts.anyObject.URL];
}
- (void)scene:(UIScene *)scene openURLContexts:(NSSet<UIOpenURLContext *> *)contexts {
    [(AirView *)self.window.rootViewController openCard:contexts.anyObject.URL];
}
@end

@interface AirApp : UIResponder <UIApplicationDelegate>
@end
@implementation AirApp
@end
int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(AirApp.class)); }
}
